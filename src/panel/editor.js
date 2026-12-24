import {
	autocompletion,
	closeBrackets,
	closeBracketsKeymap,
	completionKeymap
} from "@codemirror/autocomplete";
import {
	defaultKeymap,
	history,
	historyKeymap,
	indentWithTab,
	insertNewlineAndIndent
} from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { php } from "@codemirror/lang-php";
import { yaml } from "@codemirror/lang-yaml";
import {
	bracketMatching,
	foldGutter,
	foldKeymap,
	indentOnInput,
	indentUnit,
	syntaxHighlighting
} from "@codemirror/language";
import {
	highlightSelectionMatches,
	search,
	searchKeymap
} from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import {
	crosshairCursor,
	drawSelection,
	dropCursor,
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	keymap,
	lineNumbers,
	placeholder,
	rectangularSelection
} from "@codemirror/view";
import { tagHighlighter, tags as t } from "@lezer/highlight";
import classes from "./classes.js";
import email from "./email.js";
import files from "./files.js";
import inspect from "./inspect.js";
import placeholders from "./placeholders.js";
import rename from "./rename.js";

const languages = {
	css,
	html: () => html({ autoCloseTags: true, matchClosingTags: true }),
	js: javascript,
	json,
	php,
	yaml
};

/**
 * Parts of the code with a class for each color of a theme
 */
const highlighter = tagHighlighter(
	[
		["comment", [t.comment]],
		[
			"punctuation",
			[t.punctuation, t.operator, t.documentMeta, t.processingInstruction]
		],
		["tag", [t.tagName]],
		["attribute", [t.attributeName, t.className, t.labelName, t.modifier]],
		["property", [t.propertyName]],
		["string", [t.string, t.attributeValue, t.url, t.regexp]],
		["number", [t.number, t.unit, t.bool, t.null, t.color, t.atom]],
		["keyword", [t.keyword]],
		[
			"function",
			[t.function(t.variableName), t.function(t.propertyName), t.typeName]
		],
		["variable", [t.variableName]],
		["error", [t.invalid]]
	].flatMap(([name, tags]) =>
		tags.map((tag) => ({ tag, class: `cm-code-${name}` }))
	)
);

const locked = (disabled) => [
	EditorState.readOnly.of(disabled),
	EditorView.editable.of(disabled === false)
];

/**
 * Arrow of the Panel to fold a tag or rule, see `.cm-code-fold` for its place
 */
const arrow = (phrases, icons) => (isOpen) => {
	const icon = isOpen ? "angle-down" : "angle-right";
	const marker = document.createElement("span");

	marker.className = "cm-code-fold";
	marker.title = isOpen ? phrases.fold : phrases.unfold;
	marker.innerHTML = `<svg aria-hidden="true" class="k-icon"><use href="${icons}#icon-${icon}" /></svg>`;

	return marker;
};

/**
 * An editor of CodeMirror
 *
 * Functions return values that can change: `classes` the code with the class
 * names, `files`, `placeholders` and `snippets` those of the field. With
 * `inspect`, the elements under the pointer show in the preview. `email`
 * translates what the check for mail apps says, `null` turns it off.
 * `extensions` adds more, such as the parts of `parts.js`.
 */
export default (parent, options) => {
	const access = new Compartment();
	const view = new EditorView({
		parent,
		doc: options.value,
		extensions: [
			options.lineNumbers
				? [
						lineNumbers(),
						highlightActiveLineGutter(),
						foldGutter({ markerDOM: arrow(options.phrases, options.icons) })
					]
				: [],
			history(),
			drawSelection(),
			dropCursor(),
			EditorState.allowMultipleSelections.of(true),
			EditorState.tabSize.of(2),
			indentUnit.of("\t"),
			indentOnInput(),
			bracketMatching(),
			closeBrackets(),
			autocompletion({ icons: false }),
			rectangularSelection(),
			crosshairCursor(),
			highlightActiveLine(),
			highlightSelectionMatches(),
			search({ top: true }),
			EditorState.phrases.of(options.phrases),
			EditorView.lineWrapping,
			EditorView.contentAttributes.of(options.attributes),
			syntaxHighlighting(highlighter),
			options.placeholder ? placeholder(options.placeholder) : [],
			languages[options.language](),
			options.language === "html" ? rename : [],
			options.placeholders().length > 0 || options.snippets().length > 0
				? placeholders(options.placeholders, options.snippets, options.filters ?? (() => []))
				: [],
			classes(options.language, options.classes),
			files(options.files),
			typeof options.inspect === "string"
				? inspect({
						language: options.language,
						overlay: options.overlay,
						placeholders: options.placeholders,
						snippets: options.snippets,
						source: options.inspect,
						// a mail is for the screen, all other code may be for paper
						unit: options.email ? "px" : "mm"
					})
				: [],
			options.email && ["css", "html"].includes(options.language)
				? email(options.email)
				: [],
			access.of(locked(options.disabled)),
			options.extensions ?? [],
			EditorView.domEventHandlers({
				blur: () => void options.onBlur?.(),
				focus: () => void options.onFocus?.()
			}),
			keymap.of([
				{ key: "Mod-Enter", run: () => options.onSubmit() ?? true },
				...closeBracketsKeymap,
				...completionKeymap,
				...defaultKeymap,
				...searchKeymap,
				...historyKeymap,
				...foldKeymap,
				indentWithTab
			]),
			EditorView.updateListener.of((update) => {
				if (update.docChanged) {
					options.onChange(update.state.doc.toString());
				}
			})
		]
	});

	return {
		view,
		/**
		 * Replaces the selection, with the indentation of its line. In front of
		 * this indentation, the text gets a line of its own, a block also at
		 * the end of a line.
		 */
		insert(text, isBlock = false) {
			const cursor = view.state.selection.main;
			const current = view.state.doc.lineAt(cursor.from);

			if (
				isBlock &&
				cursor.empty &&
				cursor.from === current.to &&
				current.text.trim() !== ""
			) {
				insertNewlineAndIndent(view);
			}

			const { empty, from } = view.state.selection.main;
			const line = view.state.doc.lineAt(from);
			const [indent] = line.text.match(/^\s*/);
			const isBefore =
				empty && from < line.from + indent.length && indent !== line.text;
			const code = text.replace(/\n/g, `\n${indent}`);

			view.focus();
			view.dispatch(
				isBefore
					? {
							changes: { from: line.from, insert: `${indent}${code}\n` },
							selection: { anchor: line.from + indent.length + code.length }
						}
					: view.state.replaceSelection(code),
				{ scrollIntoView: true, userEvent: "input" }
			);
		},
		lock(disabled) {
			view.dispatch({ effects: access.reconfigure(locked(disabled)) });
		},
		/**
		 * Takes over a value from outside, such as after discarding changes
		 */
		replace(value) {
			if (value !== view.state.doc.toString()) {
				view.dispatch({
					changes: { from: 0, to: view.state.doc.length, insert: value }
				});
			}
		}
	};
};
