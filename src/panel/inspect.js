import { syntaxTree } from "@codemirror/language";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { elements, marked, snippet } from "./elements.js";
import { printsSnippet, read } from "./tags.js";

const TAGS = ["OpenTag", "CloseTag", "SelfClosingTag"];

// parts of a selector that never match while nobody uses the page
const DYNAMIC =
	/::[\w-]+(?:\([^)]*\))?|:(?:before|after|first-line|first-letter|hover|active|focus-visible|focus-within|focus|visited|target)\b/gi;

const ancestor = (node, test) => {
	for (let parent = node; parent; parent = parent.parent) {
		if (test(parent)) {
			return parent;
		}
	}

	return null;
};

/**
 * Elements of HTML at a place of the code, as a selector for the elements
 * that `Template::mark()` gives the preview:
 *
 * - a tag: its element
 * - a snippet, or a placeholder that prints one: the outermost elements of it
 * - a section: the elements inside, or the one around it
 * - another placeholder: the element around it
 */
export const htmlTarget = (state, pos, { source, placeholders, snippets }) => {
	const code = state.doc.toString();
	const tree = syntaxTree(state);
	const select = (starts) => {
		const all = elements(code);
		const indexes = starts.map((from) => all.indexOf(from)).filter((index) => index !== -1);

		return indexes.length > 0
			? { selector: indexes.map((index) => marked(source, index)).join(", ") }
			: null;
	};
	const around = (at) => {
		const element = ancestor(tree.resolveInner(at, 1), ({ name }) => name === "Element");

		return element ? select([element.from]) : null;
	};
	const tag = read(code, placeholders, snippets).tags.find(
		({ from, isNested, to }) => !isNested && from <= pos && pos <= to
	);

	if (tag) {
		if (printsSnippet(tag, snippets)) {
			return { selector: snippet(tag.name) };
		}

		const from = tag.start ?? tag.from;
		const to = tag.end;

		if (to === undefined) {
			return around(from);
		}

		const inside = [];

		tree.iterate({
			from,
			to,
			enter: (node) => {
				if (node.name === "Element" && node.from >= from && node.to <= to) {
					inside.push(node.from);
					return false;
				}
			}
		});

		return inside.length > 0 ? select(inside) : around(from);
	}

	for (const side of [1, -1]) {
		const node = ancestor(tree.resolveInner(pos, side), ({ name }) => TAGS.includes(name));

		if (node) {
			return select([node.parent.from]);
		}
	}

	return null;
};

/**
 * Splits a list of selectors at its commas, with the place of each
 */
const split = (text, offset) => {
	const parts = [];
	let depth = 0;
	let start = 0;

	for (let index = 0; index <= text.length; index++) {
		const char = text[index];

		if (char === "(" || char === "[") {
			depth++;
		} else if (char === ")" || char === "]") {
			depth--;
		} else if ((char === "," && depth === 0) || index === text.length) {
			parts.push({ from: offset + start, to: offset + index, text: text.slice(start, index).trim() });
			start = index + 1;
		}
	}

	return parts.filter(({ text }) => text !== "");
};

/**
 * The selector of a rule, inside the rules around it
 */
const selectorOf = (state, rule, pos = null) => {
	const block = rule.getChild("Block");
	const from = rule.from;
	const parts = split(state.sliceDoc(from, block?.from ?? rule.to), from);
	const part = pos !== null && block && pos < block.from ? parts.find((item) => item.from <= pos && pos <= item.to) : null;
	const selector = part ? part.text : parts.map(({ text }) => text).join(", ");
	const parent = ancestor(rule.parent, ({ name }) => name === "RuleSet");

	if (!parent) {
		return selector;
	}

	const outer = `:is(${selectorOf(state, parent)})`;

	return split(selector, 0)
		.map(({ text }) => (text.includes("&") ? text.replaceAll("&", outer) : `${outer} ${text}`))
		.join(", ");
};

/**
 * Elements of a rule of CSS at a place of the code: those of the selector
 * under the pointer, or of all selectors inside the rule. `@page` shows
 * the sheet with its margins.
 */
export const cssTarget = (state, pos) => {
	let node = syntaxTree(state).resolveInner(pos, 1);

	for (; node; node = node.parent) {
		if (node.name === "AtRule") {
			const keyword = node.getChild("AtKeyword");

			if (keyword && state.sliceDoc(keyword.from, keyword.to).toLowerCase() === "@page") {
				return { page: true };
			}
		}

		if (node.name === "RuleSet") {
			const selector = selectorOf(state, node, pos)
				.replace(DYNAMIC, "")
				.replace(/([>+~]\s*)(?=,|$)/g, "$1*")
				.trim();

			return selector !== "" ? { selector } : null;
		}
	}

	return null;
};

/**
 * Shows the elements of the code under the pointer in the preview of Kirby.
 * `source` is the name of a snippet, empty for the code itself, `unit` the
 * one of the sizes, `overlay` shows and hides the boxes, see `overlay.js`.
 */
export default ({ language, overlay, placeholders, snippets, source, unit }) => {
	const find =
		language === "html"
			? (state, pos) => htmlTarget(state, pos, { source, placeholders: placeholders(), snippets: snippets() })
			: language === "css"
				? cssTarget
				: null;

	if (find === null) {
		return [];
	}

	let frame = 0;

	const leave = () => {
		cancelAnimationFrame(frame);
		overlay.hide();
	};

	return [
		EditorView.domEventHandlers({
			mousemove(event, view) {
				cancelAnimationFrame(frame);
				frame = requestAnimationFrame(() => {
					const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
					const target = pos !== null ? find(view.state, pos) : null;

					return target ? overlay.show({ ...target, unit }) : overlay.hide();
				});
			},
			mouseleave: leave
		}),
		// the preview changes with the code
		EditorView.updateListener.of((update) => update.docChanged && leave()),
		ViewPlugin.define(() => ({ destroy: leave }))
	];
};
