import { EditorState } from "@codemirror/state";

/**
 * Suggests class names from the field next to it: those of the CSS in an
 * attribute `class`, and those of the HTML after a dot in CSS
 */
const CLASSES = {
	html: {
		before: /\bclass\s*=\s*(["'])[^"'<>]*$/,
		word: /[\w-]*/,
		names: (css) =>
			[...css.replace(/\/\*[^]*?\*\/|url\([^)]*\)|"[^"]*"/g, "").matchAll(/\.(-?[a-z_][\w-]*)(?=[^{};]*\{)/gi)].map(
				([, name]) => name
			)
	},
	css: {
		before: /(^|[\s,>+~}&)*\w\]])\.[\w-]*$/,
		word: /[\w-]*/,
		names: (html) =>
			[...html.replace(/\{\{[^}]*\}\}/g, " ").matchAll(/\bclass\s*=\s*(["'])(.*?)\1/g)].flatMap(
				([, , names]) => names.split(/\s+/)
			)
	}
};

const complete = (rule, language, code) => (context) => {
	const line = context.state.doc.lineAt(context.pos);
	const before = context.state.sliceDoc(line.from, context.pos);

	if (rule.before.test(before) === false) {
		return null;
	}

	// a dot inside a declaration is a number, such as `.5em`
	if (language === "css" && /:[^;{}]*$/.test(before.replace(/&?:[\w-]+(\([^)]*\))?/g, ""))) {
		return null;
	}

	const names = [...new Set(rule.names(code() ?? ""))].filter(Boolean).sort();

	return {
		from: context.matchBefore(rule.word)?.from ?? context.pos,
		options: names.map((label) => ({ label, type: "class", boost: 1 })),
		validFor: /^[\w-]*$/
	};
};

export default (language, code) => {
	const rule = CLASSES[language];
	// the editor compares the function, so it has to stay the same
	const data = rule ? [{ autocomplete: complete(rule, language, code) }] : [];

	return EditorState.languageData.of(() => data);
};
