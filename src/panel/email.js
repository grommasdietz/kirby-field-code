import { cssLanguage } from "@codemirror/lang-css";
import { syntaxTree } from "@codemirror/language";
import { linter, nextDiagnostic } from "@codemirror/lint";
import { keymap, tooltips } from "@codemirror/view";
import support from "./email-support.json" with { type: "json" };

/**
 * Marks HTML and CSS that mail apps do not support, with the data of Can I
 * email, see `tools/update-email-support.mjs`. It expects the CSS in the
 * attributes `style`, where an inliner writes it before a mail is sent. So
 * selectors are fine, but not those that only work in a `<style>`.
 */
const STYLES = cssLanguage.parser.configure({ top: "Styles" });

// Properties whose names differ from those of the data
const PROPERTIES = [
	[/^--.*/, "css-variables"],
	[/^(column|row)-gap$/, "css-gap"],
	[/^(left|right|top|bottom)$/, "css-left-right-top-bottom"],
	[/^inset-.*/, "css-inset"],
	[/^grid-template-.*/, "css-grid-template"],
	[/^(columns|column-(fill|rule|span|width).*)$/, "css-column-layout-properties"],
	[/^block-size$/, "css-block-inline-size"],
	[/^border-(start|end)-(start|end)-radius$/, "css-border-radius-logical"],
	[/^border-(top|bottom)-(left|right)-radius$/, "css-border-radius"],
	[/^border-(inline|block)$/, "css-border-inline-block"],
	[/^border-(inline|block)-(start|end)$/, "css-border-inline-block-individual"],
	[/^border-(inline|block)-.*/, "css-border-inline-block-longhand"],
	[/^border-image-.*/, "css-border-image"],
	[/^(margin|padding)-(inline|block)$/, "css-$1-inline-block"],
	[/^(margin|padding)-(inline|block)-(start|end)$/, "css-$1-$2-start-end"],
	[/^(animation|transition)-.*/, "css-$1"],
	[/^text-emphasis-(color|style)$/, "css-text-emphasis"],
	[/^mask(-.*)?$/, "css-mask-image"],
	[/^scroll-(snap|margin|padding).*/, "css-scroll-snap"],
	[/^(overflow|background-position)-[xy]$/, "css-$1"]
];

const FUNCTIONS = {
	calc: "css-unit-calc",
	clamp: "css-function-clamp",
	"conic-gradient": "css-conic-gradient",
	lab: "css-modern-color",
	lch: "css-modern-color",
	"light-dark": "css-function-light-dark",
	"linear-gradient": "css-linear-gradient",
	max: "css-function-max",
	min: "css-function-min",
	oklab: "css-modern-color",
	oklch: "css-modern-color",
	"radial-gradient": "css-radial-gradient",
	rgba: "css-rgba",
	var: "css-variables"
};

const VALUES = {
	"fit-content": "css-intrinsic-size",
	"max-content": "css-intrinsic-size",
	"min-content": "css-intrinsic-size",
	initial: "css-unit-initial"
};

const DISPLAY = {
	flex: "css-display-flex",
	grid: "css-display-grid",
	"inline-flex": "css-display-flex",
	"inline-grid": "css-display-grid"
};

const MEDIA = {
	"-webkit-device-pixel-ratio": "css-at-media-device-pixel-ratio",
	"-webkit-min-device-pixel-ratio": "css-at-media-device-pixel-ratio",
	"any-hover": "css-at-media-hover",
	hover: "css-at-media-hover",
	orientation: "css-at-media-orientation",
	"prefers-color-scheme": "css-at-media-prefers-color-scheme",
	"prefers-reduced-motion": "css-at-media-prefers-reduced-motion"
};

// Rules with a node of their own in the tree of the code
const RULES = {
	ImportStatement: "css-at-import",
	KeyframesStatement: "css-at-keyframes",
	SupportsStatement: "css-at-supports"
};

// Inliners know the others, such as `:first-child`
const PSEUDO =
	/^(active|checked|default|focus|focus-visible|focus-within|has|hover|target|visited)$/;
const PSEUDO_ELEMENTS =
	/^(after|before|first-letter|first-line|marker|placeholder)$/;

const ELEMENTS = {
	article: "html-semantics",
	aside: "html-semantics",
	button: "html-button-submit",
	details: "html-semantics",
	embed: "html-object",
	figcaption: "html-semantics",
	figure: "html-semantics",
	footer: "html-semantics",
	header: "html-semantics",
	input: "html-input-text",
	main: "html-semantics",
	map: "html-image-maps",
	mark: "html-semantics",
	nav: "html-semantics",
	section: "html-semantics",
	summary: "html-semantics",
	time: "html-semantics"
};

const ATTRIBUTES = {
	command: "html-command-attribute",
	commandfor: "html-command-attribute",
	dir: "html-dir",
	hidden: "html-hidden",
	inert: "css-inert-attribute",
	loading: "html-loading-attribute",
	popover: "html-popover",
	required: "html-required",
	sizes: "html-srcset",
	srcset: "html-srcset",
	usemap: "html-image-maps"
};

const IMAGES = {
	apng: "image-apng",
	avif: "image-avif",
	bmp: "image-bmp",
	heic: "image-heif",
	heif: "image-heif",
	ico: "image-ico",
	mp4: "image-mp4",
	tif: "image-tiff",
	tiff: "image-tiff",
	webp: "image-webp"
};

/**
 * What only works in part: the property, and the value it is about. The
 * messages are `grommasdietz.field-code.email.{name}`.
 */
const PARTIAL = [
	["letter-spacing", /^letter-spacing$/, /\dem\b/i],
	["margin-auto", /^margin(-|$)/, /\bauto\b/i],
	["margin-negative", /^margin(-|$)/, /(^|[\s(])-[\d.]*[1-9]/],
	["max-width", /^max-width$/, /^(?!none\b)/i],
	["padding", /^padding(-(top|right|bottom|left))?$/, /[1-9]/],
	["rgb-spaces", /./, /\brgba?\(\s*[\d.]+%?\s+[\d.]/i],
	["text-align", /^text-align$/, /^(start|end)\b/i],
	["text-transform", /^text-transform$/, /^lowercase\b/i],
	["width", /^width$/, /./]
];

const propertyOf = (name) => {
	const [pattern, slug] = PROPERTIES.find(([pattern]) => pattern.test(name)) ?? [/^/, "css-"];

	return name.replace(pattern, slug);
};

const imageOf = (source) =>
	/^data:image/i.test(source)
		? "image-base64"
		: IMAGES[source.match(/\.([a-z\d]+)(?:[?#].*)?$/i)?.[1].toLowerCase()];

/**
 * Places of a code with something that some mail apps lack, by the names of
 * the data: `slug` for a feature that is missing, `partial` for one that only
 * works in part. A code without a problem gives none.
 */
export const problems = (code, tree) => {
	const found = [];
	const text = ({ from, to }, offset = 0) => code.slice(offset + from, offset + to);

	const missing = (slug, node, offset = 0) => {
		if (support.missing[slug]) {
			found.push({ from: offset + node.from, to: offset + node.to, slug });
		}
	};

	const declaration = (node, offset) => {
		const property = node.firstChild;
		const name = text(property, offset).toLowerCase();
		const value = text({ from: property.to, to: node.to }, offset)
			.replace(/^\s*:\s*/, "")
			.replace(/\s*!\s*important\s*$/i, "");

		missing(propertyOf(name), property, offset);

		if (name === "background" && /\burl\(/i.test(value)) {
			missing("css-background-image", node, offset);
		}

		if (name === "display") {
			missing(DISPLAY[value.toLowerCase()], node, offset);
		}

		for (const [partial, properties, values] of PARTIAL) {
			if (properties.test(name) && values.test(value)) {
				found.push({
					from: offset + node.from,
					to: offset + node.to,
					partial,
					slug: support.partial[partial].slug
				});
			}
		}
	};

	/**
	 * Goes through CSS, and through HTML with the CSS in its attributes
	 */
	const walk = (tree, offset = 0) =>
		tree.iterate({
			enter: ({ name, node }) => {
				switch (name) {
					// the fonts and steps inside are no styles of an element
					case "AtRule": {
						const keyword = node.getChild("AtKeyword");

						if (keyword && text(keyword, offset).toLowerCase() === "@font-face") {
							missing("css-at-font-face", keyword, offset);
						}

						return false;
					}
					case "ImportStatement":
					case "KeyframesStatement":
						missing(RULES[name], node.firstChild, offset);
						return false;
					case "SupportsStatement":
						missing(RULES[name], node.firstChild, offset);
						return;
					case "MediaStatement": {
						const query = code.slice(offset + node.from, offset + (node.getChild("Block")?.from ?? node.to));
						const feature = Object.keys(MEDIA).find((feature) => query.includes(`(${feature}`));

						missing(MEDIA[feature] ?? "css-at-media", node.firstChild, offset);
						return;
					}
					// the condition of a rule, not a style
					case "FeatureQuery":
						return false;
					case "RuleSet":
						if (node.parent?.name === "Block" && node.parent.parent?.name === "RuleSet") {
							missing("css-nesting", node.firstChild, offset);
						}
						return;
					case "PseudoClassName": {
						const pseudo = text(node, offset).toLowerCase();

						if (PSEUDO.test(pseudo)) {
							missing(`css-pseudo-class-${pseudo}`, node, offset);
						} else if (PSEUDO_ELEMENTS.test(pseudo)) {
							missing(`css-pseudo-element-${pseudo}`, node, offset);
						}
						return;
					}
					case "Declaration":
						if (node.firstChild) {
							declaration(node, offset);
						}
						return;
					case "Callee":
						missing(FUNCTIONS[text(node, offset).toLowerCase()], node, offset);
						return;
					case "CallLiteral": {
						const source = text(node, offset).match(/^url\(\s*(["']?)(.*?)\1\s*\)$/i)?.[2];

						missing(imageOf(source ?? ""), node, offset);
						return;
					}
					case "Unit":
						missing(`css-unit-${text(node, offset).toLowerCase()}`, node.parent, offset);
						return;
					case "ValueName":
						missing(VALUES[text(node, offset).toLowerCase()], node, offset);
						return;
					case "TagName": {
						// also the name of an element in a selector
						if (["OpenTag", "SelfClosingTag"].includes(node.parent.name)) {
							const element = text(node, offset).toLowerCase();

							missing(ELEMENTS[element] ?? `html-${element}`, node, offset);
						}
						return;
					}
					case "Attribute":
						attribute(node);
				}
			}
		});

	const attribute = (node) => {
		const name = node.getChild("AttributeName");
		const value = node.getChild("AttributeValue") ?? node.getChild("UnquotedAttributeValue");

		if (!name) {
			return;
		}

		const key = text(name).toLowerCase();

		missing(ATTRIBUTES[key], name);

		if (!value) {
			return;
		}

		const [, quote, content] = text(value).match(/^(["']?)([^]*?)\1$/);
		const from = value.from + quote.length;

		if (key === "style") {
			walk(STYLES.parse(content), from);
		} else if (key === "src") {
			missing(imageOf(content.trim()), value);
		}
	};

	walk(tree);

	return found;
};

/**
 * The marks in the editor. `phrase` translates a message with the names of
 * the mail apps, `F8` goes to the next one.
 */
export default (phrase) => [
	linter(
		({ state }) =>
			problems(state.doc.toString(), syntaxTree(state)).map(({ from, to, partial, slug }) => {
				const clients = partial ? support.partial[partial].clients : support.missing[slug];
				const message = phrase(partial ?? "missing", clients);

				return {
					from,
					to,
					severity: partial ? "info" : "warning",
					message,
					renderMessage: () => {
						const node = document.createElement("div");
						const link = document.createElement("a");

						link.href = `https://www.caniemail.com/features/${slug}/`;
						link.rel = "noreferrer";
						link.target = "_blank";
						link.textContent = "Can I email";
						node.append(message, " ", link);

						return node;
					}
				};
			}),
		{ delay: 300 }
	),
	keymap.of([{ key: "F8", run: nextDiagnostic }]),
	// some space to the edge of the window
	tooltips({
		tooltipSpace: () => ({ top: 8, left: 8, right: innerWidth - 8, bottom: innerHeight - 8 })
	})
];
