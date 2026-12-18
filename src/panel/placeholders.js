import { EditorState, StateField } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { read } from "./tags.js";

const known = Decoration.mark({ class: "cm-code-placeholder" });
const unknown = Decoration.mark({
	class: "cm-code-placeholder cm-code-error"
});

/**
 * Colors the placeholders, unknown ones and those with an unknown format
 * as an error
 */
const highlight = (placeholders, snippets, filters) => {
	const isKnown = (tag) =>
		tag.isKnown && tag.filters.every((filter) => filters().includes(filter));
	const decorate = (state) =>
		Decoration.set(
			read(state.doc.toString(), placeholders(), snippets())
				.tags.filter(({ isNested }) => !isNested)
				.map((tag) => (isKnown(tag) ? known : unknown).range(tag.from, tag.to))
		);

	return StateField.define({
		create: decorate,
		update: (value, { docChanged, state }) =>
			docChanged ? decorate(state) : value,
		provide: (field) => EditorView.decorations.from(field)
	});
};

/**
 * Replaces everything from the opening braces to the closing ones, which
 * the editor may have added already
 */
const apply = (text) => (view, completion, from, to) => {
	const before = view.state.sliceDoc(Math.max(0, from - 10), from);
	const after = view.state.sliceDoc(to, to + 10);
	const start = from - before.match(/\{\{\s*$/)[0].length;
	const end = to + after.match(/^\s*\}{0,2}/)[0].length;

	view.dispatch({
		changes: { from: start, to: end, insert: text },
		selection: { anchor: start + text.length },
		userEvent: "input.complete"
	});
};

/**
 * Suggests names after `{{`: the end of the open section, its fields, then
 * all others and the snippets
 */
const complete = (placeholders, snippets) => (context) => {
	const match = context.matchBefore(/\{\{\s*[#^/>]?\s*[\w.-]*/);

	if (match === null) {
		return null;
	}

	const [, sign, name] = match.text.match(/^\{\{\s*([#^/>]?)\s*([\w.-]*)$/);
	const { sections } = read(
		context.state.sliceDoc(0, match.from),
		placeholders()
	);
	const options = [];
	const add = (name, detail, boost, sign = "") =>
		options.push({
			apply: apply(`{{${sign} ${name} }}`),
			boost,
			detail,
			label: sign + name,
			type: sign ? "keyword" : "variable"
		});

	if (sections.length > 0) {
		add(sections.at(-1).name, "", 99, "/");
	}

	const scopes = [
		placeholders(),
		...sections.map(({ definition }) => definition?.fields ?? [])
	];

	scopes.forEach((scope, level) => {
		for (const { fields, label, list, name } of scope) {
			const hasSnippet = snippets().some((snippet) => snippet.name === name);

			if (sign === "#" || sign === "^") {
				add(name, label, level, sign);
			} else if (list) {
				add(name, label, level - 1, "#");
			}

			if (fields.length === 0 || hasSnippet) {
				add(name, label, level);
			}

			if (!list) {
				fields.forEach((field) =>
					add(`${name}.${field.name}`, `${label}: ${field.label}`, level - 1)
				);
			}
		}
	});

	snippets().forEach(({ label, name }) => add(name, label, -2, ">"));

	return {
		// the sign is part of the label
		from: match.to - name.length - (sign ? 1 : 0),
		options: options.filter(({ label }) => sign === "" || label[0] === sign),
		validFor: /^[#^/>]?[\w.-]*$/
	};
};

/**
 * Suggests the formats after the pipe of a placeholder, `{{ date | long }}`
 */
const completeFilters = (filters) => (context) => {
	const match = context.matchBefore(/\{\{\s*[a-z][\w.-]*(?:\s*\|\s*[\w-]+(?:\(\s*"[^"]*"\s*\))?)*\s*\|\s*[\w-]*/i);

	if (match === null) {
		return null;
	}

	const name = match.text.match(/[\w-]*$/)[0];

	return {
		from: match.to - name.length,
		options: filters().map((filter) => ({
			label: filter,
			type: "function",
			apply: filter === "date" ? 'date("d. MMMM y")' : filter
		})),
		validFor: /^[\w-]*$/
	};
};

export default (placeholders, snippets, filters = () => []) => {
	// the editor compares the function, so it has to stay the same
	const data = [
		{ autocomplete: complete(placeholders, snippets) },
		{ autocomplete: completeFilters(filters) }
	];

	return [
		highlight(placeholders, snippets, filters),
		EditorState.languageData.of(() => data)
	];
};
