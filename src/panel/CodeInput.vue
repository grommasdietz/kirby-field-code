<template>
	<div
		:class="['k-code-input', $attrs.class]"
		:data-disabled="disabled"
		:data-inherited="isInherited"
		:data-mode="theme?.mode"
		:data-size="size"
		:style="colors"
		@keydown="onKeydown"
	>
		<k-code-placeholders
			v-if="(bar.placeholders.length || bar.snippets.length) && !disabled"
			:code="bar.code"
			:is-locked="bar.isLocked"
			:placeholders="bar.placeholders"
			:scope="bar.scope"
			:snippets="bar.snippets"
			@insert="(text, isBlock) => target().insert(text, isBlock)"
			@leave="leave"
			@show="show"
		/>
		<p v-if="isInherited" class="k-code-input-inherited">
			{{ $t("grommasdietz.code.inherit") }}
			<k-button
				v-if="!disabled"
				:text="$t('grommasdietz.code.inherit.change')"
				icon="edit"
				size="xs"
				variant="filled"
				@click="change"
			/>
		</p>
		<div ref="editor" class="k-code-input-editor" @mousedown="onMousedown"></div>
	</div>
</template>

<script>
import createEditor from "./editor.js";
import { Parts } from "./parts.js";

/**
 * The editor. CodeMirror holds the code while it is written and reports
 * each change, as a textarea does. As long as there is none, it shows the
 * inherited code, which is locked.
 *
 * With `editSnippets`, each snippet opens inside the code that prints it,
 * as an editor of its own, see `parts.js`. The value then has the `code`
 * and the `snippets` that differ from those of the field, and a snippet is
 * locked until it is changed, as the code is.
 *
 * The editor that has the focus keeps what it shows: the value that comes
 * back from the Panel is not written into it. An emptied code or snippet
 * therefore stays empty while it is edited, and follows the one above again
 * once it is left or saved.
 */
export default {
	inheritAttrs: false,
	props: {
		autofocus: Boolean,
		// code with the class names to suggest, from another field
		classSource: String,
		disabled: Boolean,
		editSnippets: Boolean,
		files: {
			type: Array,
			default: () => []
		},
		// names of the formats after a pipe
		filters: {
			type: Array,
			default: () => []
		},
		id: [Number, String],
		inherit: String,
		// name of the code in the preview, see `Template::mark()`
		inspect: {
			type: String,
			default: null
		},
		label: String,
		language: {
			type: String,
			default: "html"
		},
		// more code with class names
		library: String,
		lineNumbers: {
			type: Boolean,
			default: true
		},
		placeholder: String,
		placeholders: {
			type: Array,
			default: () => []
		},
		size: String,
		snippets: {
			type: Array,
			default: () => []
		},
		spellcheck: Boolean,
		theme: Object,
		value: [String, Object]
	},
	emits: ["input", "submit"],
	data() {
		return {
			// whether the code itself is being edited
			isEditing: false,
			// the snippet whose editor is in use
			scope: null
		};
	},
	computed: {
		/**
		 * The placeholders above the editor in use
		 */
		bar() {
			const part = this.scope ? this.part(this.scope) : null;

			if (part === null) {
				return {
					code: this.code,
					isLocked: this.isInherited,
					placeholders: this.placeholders,
					scope: null,
					snippets: this.allSnippets
				};
			}

			return {
				code: part.code,
				isLocked: part.isLocked,
				placeholders: this.partPlaceholders(this.scope),
				scope: part.label,
				snippets: this.allSnippets.filter(({ name }) => name !== this.scope)
			};
		},
		/**
		 * The snippets with the changes of the field
		 */
		allSnippets() {
			return this.snippets.map((snippet) => ({
				...snippet,
				code: this.own.snippets[snippet.name] || snippet.code
			}));
		},
		code() {
			return this.own.code || this.inherit || "";
		},
		colors() {
			return Object.fromEntries(
				Object.entries(this.theme?.colors ?? {}).map(([name, color]) => [
					`--code-theme-${name}`,
					color
				])
			);
		},
		isInherited() {
			return !this.own.code && Boolean(this.inherit) && !this.isEditing;
		},
		isLocked() {
			return this.disabled || this.isInherited;
		},
		/**
		 * The value of the field, also for code alone
		 */
		own() {
			const value = this.value;

			if (this.editSnippets && value !== null && typeof value === "object") {
				return {
					code: value.code ?? "",
					// PHP sends an empty object as a list
					snippets: Array.isArray(value.snippets) ? {} : { ...value.snippets }
				};
			}

			return { code: typeof value === "string" ? value : "", snippets: {} };
		}
	},
	watch: {
		allSnippets() {
			this.parts?.refresh();
		},
		code(code) {
			// what was typed right now is already there
			if (this.editor.view.hasFocus === false) {
				this.editor.replace(code);
			}
		},
		disabled() {
			this.parts?.refresh();
		},
		isLocked(isLocked) {
			this.editor.lock(isLocked);
		}
	},
	created() {
		// not reactive, as Vue would wrap all objects of the editors
		this.editor = null;
		this.parts = null;
		this.scopeEditor = null;
	},
	mounted() {
		if (this.editSnippets) {
			this.parts = new Parts({
				change: (name) => this.emitValue(this.own.code, { ...this.own.snippets, [name]: this.part(name).code }),
				create: (parent, { name, ...options }) =>
					createEditor(parent, {
						...this.options(),
						...options,
						attributes: {
							"aria-label": this.part(name).label,
							spellcheck: String(this.spellcheck ?? false)
						},
						inspect: this.inspect === null ? null : name,
						onChange: (value) => {
							if (value !== this.part(name).code) {
								this.emitValue(this.own.code, { ...this.own.snippets, [name]: value });
							}
						},
						placeholder: null,
						placeholders: () => this.partPlaceholders(name),
						snippets: () => this.allSnippets.filter((snippet) => snippet.name !== name)
					}),
				icons: this.$panel.urls.icons,
				phrases: {
					change: this.$t("grommasdietz.code.inherit.change"),
					fold: this.$t("grommasdietz.code.fold"),
					inherited: this.$t("grommasdietz.code.part.inherited"),
					loop: this.$t("grommasdietz.code.part.loop"),
					own: this.$t("grommasdietz.code.part.own"),
					reset: this.$t("grommasdietz.code.inherit.reset"),
					unfold: this.$t("grommasdietz.code.unfold")
				},
				placeholders: () => this.placeholders,
				released: (editor) => {
					if (editor && editor === this.scopeEditor) {
						this.leave();
					}
				},
				reset: (name) => {
					const { [name]: removed, ...snippets } = this.own.snippets;

					this.emitValue(this.own.code, snippets);
				},
				scope: (name, editor) => {
					this.scope = name;
					this.scopeEditor = editor;
				},
				snippet: (name) => this.part(name),
				snippets: () => this.allSnippets
			});
		}

		this.editor = createEditor(this.$refs.editor, {
			...this.options(),
			attributes: {
				"aria-label": this.label ?? "",
				id: String(this.id ?? ""),
				spellcheck: String(this.spellcheck ?? false)
			},
			disabled: this.isLocked,
			extensions: this.parts?.extension() ?? [],
			onBlur: () => {
				this.isEditing = false;
			},
			onChange: (value) => {
				if (value !== this.code) {
					this.emitValue(value, this.own.snippets);
				}
			},
			onFocus: () => {
				this.isEditing = this.isLocked === false;
				this.leave();
			},
			value: this.code
		});

		if (this.autofocus) {
			this.focus();
		}
	},
	beforeUnmount() {
		this.parts?.destroy();
		this.editor.view.destroy();
	},
	methods: {
		/**
		 * Takes over the inherited code to change it
		 */
		async change() {
			this.emitValue(this.inherit, this.own.snippets);
			await this.$nextTick();
			this.focus();
		},
		/**
		 * Code alone, or the code with the changed snippets, sorted as PHP
		 * stores them. An empty one stays while it is edited, PHP leaves
		 * it out, so that it follows the one above again.
		 */
		emitValue(code, snippets) {
			if (this.editSnippets === false) {
				return this.$emit("input", code);
			}

			const names = Object.keys(snippets).sort();

			this.$emit("input", {
				code,
				snippets: Object.fromEntries(names.map((name) => [name, snippets[name]]))
			});
		},
		focus() {
			this.editor?.view.focus();
		},
		leave() {
			this.scope = null;
			this.scopeEditor = null;
		},
		/**
		 * Keeps shortcuts of the editor from the Panel, such as `Esc`, which
		 * would close the preview, and `Cmd /`, which would open the search
		 */
		onKeydown(event) {
			if (event.defaultPrevented || event.key === "Escape") {
				event.stopPropagation();
			}
		},
		// the code around the snippets, also while it is locked
		onMousedown(event) {
			if (event.target.closest(".cm-code-part") === null) {
				this.leave();
			}
		},
		/**
		 * Options of all editors
		 */
		options() {
			return {
				classes: () => [this.classSource, this.library].join("\n"),
				files: () => this.files,
				filters: () => this.filters,
				icons: this.$panel.urls.icons,
				inspect: this.inspect,
				language: this.language,
				lineNumbers: this.lineNumbers,
				onSubmit: () => this.$emit("submit"),
				phrases: this.phrases(),
				placeholder: this.placeholder,
				placeholders: () => this.placeholders,
				snippets: () => this.allSnippets
			};
		},
		/**
		 * A snippet as the field shows it
		 */
		part(name) {
			const above = this.snippets.find((snippet) => snippet.name === name);
			const isOwn = Object.hasOwn(this.own.snippets, name);
			const code = isOwn ? this.own.snippets[name] : (above?.code ?? "");

			return {
				canChange: !this.disabled && !isOwn && code !== "",
				canReset: !this.disabled && isOwn,
				code,
				isLocked: this.disabled || (!isOwn && code !== ""),
				isOwn,
				label: above?.label ?? name
			};
		},
		/**
		 * Placeholders for a snippet, which can be anywhere: none is required,
		 * as in `Placeholders::forSnippets()`. The snippet of a list has the
		 * fields of its entries first, those of other lists only as
		 * suggestions.
		 */
		partPlaceholders(name) {
			const names = this.placeholders.map((placeholder) => placeholder.name);
			const own = this.placeholders.find((placeholder) => placeholder.name === name && placeholder.list);
			const fields = this.placeholders
				.filter(({ list }) => list)
				.flatMap(({ fields }) => fields)
				.filter((field, index, all) => names.includes(field.name) === false && all.findIndex(({ name }) => name === field.name) === index)
				.map((field) => ({
					...field,
					hidden: own?.fields.some(({ name }) => name === field.name) !== true,
					isField: own?.fields.some(({ name }) => name === field.name) === true
				}));

			return [...fields.filter(({ isField }) => isField), ...this.placeholders, ...fields.filter(({ isField }) => !isField)].map((placeholder) => ({
				...placeholder,
				multiple: true,
				required: false
			}));
		},
		phrases() {
			const t = (key) => this.$t(`grommasdietz.code.search.${key}`);

			return {
				Find: t("find"),
				Replace: t("replace"),
				all: t("all"),
				"by word": t("word"),
				close: t("close"),
				fold: this.$t("grommasdietz.code.fold"),
				"match case": t("case"),
				next: t("next"),
				previous: t("previous"),
				regexp: t("regexp"),
				replace: t("replace"),
				"replace all": t("replace.all"),
				unfold: this.$t("grommasdietz.code.unfold")
			};
		},
		/**
		 * Shows a placeholder in the editor in use. One in a snippet opens
		 * the snippet below its tag.
		 */
		show(tag) {
			const target = this.target();

			target.select(tag.from, tag.to);

			if (tag.isNested && this.parts) {
				this.parts.reveal(tag.snippet, target.view);
			}
		},
		/**
		 * The editor in use, for the placeholders
		 */
		target() {
			return (this.scope && this.scopeEditor) || this.editor;
		}
	}
};
</script>

<style>
.k-code-input {
	--code-input-min: 5rem;

	display: flex;
	flex-direction: column;
	/* leaves room for the header, so the placeholders always stay in view */
	max-height: calc(100vh - 12rem);
	color: var(--code-theme-text);
	background: var(--code-theme-background);
	border-radius: var(--input-rounded);
	overflow: hidden;
}
.k-code-input[data-mode="light"] {
	color-scheme: light;
}
.k-code-input[data-mode="dark"] {
	color-scheme: dark;
}
.k-code-input[data-size="small"] {
	--code-input-min: 7.5rem;
}
.k-code-input[data-size="medium"] {
	--code-input-min: 15rem;
}
.k-code-input[data-size="large"] {
	--code-input-min: 30rem;
}
.k-code-input[data-size="huge"] {
	--code-input-min: 45rem;
}
.k-code-input-editor {
	display: flex;
	flex-direction: column;
	min-height: 0;
}
.k-code-input .cm-editor {
	min-height: min(var(--code-input-min), 100%);
	flex: 0 1 auto;
	line-height: 1.6;
}
.k-code-input .cm-editor.cm-focused {
	outline: 0;
}
.k-code-input .cm-scroller {
	min-height: var(--code-input-min);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	line-height: inherit;
	overflow: auto;
}
.k-code-input .cm-content {
	padding-block: var(--spacing-2);
	caret-color: var(--code-theme-text);
}
.k-code-input .cm-cursor {
	border-left-color: var(--code-theme-text);
}
.k-code-input .cm-gutters {
	color: var(--code-theme-gutter);
	background: var(--code-theme-background);
	border: 0;
}
/* in the middle of the first line, also if the code wraps */
.k-code-input .cm-code-fold {
	display: flex;
	align-items: center;
	height: 1lh;
	cursor: pointer;
}
.k-code-input .cm-code-fold .k-icon {
	--icon-size: 0.875rem;
}
.k-code-input .cm-activeLineGutter {
	color: var(--code-theme-text);
	background: none;
}
.k-code-input .cm-activeLine {
	background: none;
}
.k-code-input .cm-focused .cm-activeLine {
	background: color-mix(in srgb, currentcolor 4%, transparent);
}
.k-code-input .cm-foldPlaceholder {
	color: inherit;
	background: color-mix(in srgb, currentcolor 10%, transparent);
	border: 0;
	padding-inline: var(--spacing-1);
}
.k-code-input .cm-editor .cm-selectionBackground,
.k-code-input .cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground {
	background: color-mix(in srgb, var(--color-focus) 28%, transparent);
}
.k-code-input .cm-selectionMatch,
.k-code-input .cm-searchMatch {
	background: color-mix(in srgb, var(--color-yellow-500) 30%, transparent);
}
.k-code-input .cm-searchMatch-selected {
	background: color-mix(in srgb, var(--color-orange-500) 50%, transparent);
}
.k-code-input .cm-editor.cm-focused .cm-matchingBracket {
	background: color-mix(in srgb, var(--color-focus) 24%, transparent);
}
.k-code-input .cm-editor.cm-focused .cm-nonmatchingBracket {
	color: var(--code-theme-error);
	background: none;
}

/* Code from elsewhere */
.k-code-input-inherited {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-shrink: 0;
	padding: var(--spacing-1) var(--spacing-2);
	color: var(--color-text-dimmed);
	font-size: var(--text-xs);
	border-bottom: 1px solid var(--color-border);
}
.k-code-input-inherited .k-button {
	--button-color-text: var(--color-text);
}
.k-code-input[data-inherited="true"] > .k-code-input-editor > .cm-editor > .cm-scroller > .cm-content > .cm-line,
.cm-code-part[data-locked="true"] > .cm-code-part-body > .cm-editor > .cm-scroller > .cm-content > .cm-line {
	opacity: 0.6;
}

/*
  Snippets inside the code: an arrow in front of their tag, and below its
  line once open, indented as the tag. The code background gets a little
  darker for each level, as nested rows elsewhere in the Panel. CodeMirror
  cannot measure vertical margins, so a transparent border keeps the space.
*/
.cm-code-part-toggle {
	display: inline-grid;
	place-items: center;
	width: 1.25em;
	height: 1.25em;
	margin-inline-end: 0.125em;
	padding: 0;
	color: var(--code-theme-placeholder);
	vertical-align: -0.25em;
	background: none;
	border: 0;
	border-radius: var(--rounded-sm);
	cursor: pointer;
}
.cm-code-part-toggle:hover,
.cm-code-part-toggle[aria-expanded="true"] {
	background: color-mix(in srgb, var(--code-theme-placeholder) 16%, transparent);
}
.cm-code-part-toggle:disabled {
	opacity: 0.4;
	cursor: default;
}
.cm-code-part-toggle .k-icon {
	--icon-size: 0.875rem;
}
.cm-code-part {
	--code-part-background: color-mix(
		in srgb,
		var(--code-theme-text) calc(var(--level, 1) * 4%),
		var(--code-theme-background)
	);

	margin-inline-start: calc(var(--indent, 0) * 1ch);
	white-space: normal;
	background: var(--code-part-background);
	background-clip: padding-box;
	border-block-end: var(--spacing-1) solid transparent;
	border-radius: var(--rounded-sm);
}
.cm-code-part-header {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1) var(--spacing-2);
	min-height: 1.75rem;
	padding: var(--spacing-1) var(--spacing-1) 0 var(--spacing-3);
	font-family: var(--font-sans);
	font-size: var(--text-xs);
}
.cm-code-part-label {
	font-weight: var(--font-bold);
}
.cm-code-part-state {
	margin-inline-end: auto;
	opacity: 0.6;
}
.cm-code-part-button {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	height: 1.25rem;
	padding-inline: var(--spacing-2);
	color: inherit;
	font: inherit;
	background: color-mix(in srgb, currentcolor 10%, transparent);
	border: 0;
	border-radius: var(--rounded-sm);
	cursor: pointer;
}
.cm-code-part-button:hover {
	background: color-mix(in srgb, currentcolor 16%, transparent);
}
.cm-code-part-button[hidden] {
	display: none;
}
.cm-code-part-button .k-icon {
	--icon-size: 0.875rem;
}
.k-code-input .cm-code-part .cm-editor {
	min-height: 0;
	background: none;
}
.k-code-input .cm-code-part .cm-scroller {
	min-height: 0;
	overflow: visible;
}
.k-code-input .cm-code-part .cm-content {
	padding-block: var(--spacing-1);
}
.k-code-input .cm-code-part .cm-gutters {
	background: var(--code-part-background);
}

/* Panels and tooltips */
.k-code-input .cm-panels {
	color: inherit;
	background: var(--code-theme-background);
	border-bottom: 1px solid var(--color-border);
}
.k-code-input .cm-search {
	padding: var(--spacing-2);
	font-family: var(--font-sans);
	font-size: var(--text-xs);
}
.k-code-input .cm-search :is(.cm-textfield, .cm-button) {
	height: 1.5rem;
	padding-inline: var(--spacing-2);
	color: inherit;
	font-size: inherit;
	background: color-mix(in srgb, currentcolor 8%, transparent);
	border: 0;
	border-radius: var(--rounded-sm);
}
.k-code-input .cm-search .cm-textfield {
	width: 14rem;
	margin: 0.2em 0.6em 0.2em 0;
}
.k-code-input .cm-search label {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
}
.k-code-input .cm-search [name="close"] {
	inset-block-start: var(--spacing-2);
	inset-inline-end: var(--spacing-2);
	color: inherit;
	font-size: var(--text-lg);
}
.k-code-input .cm-tooltip {
	color: var(--color-white);
	background: var(--color-black);
	border: 0;
	border-radius: var(--rounded);
	box-shadow: var(--shadow-lg);
	overflow: hidden;
	z-index: 10;
}
.k-code-input .cm-tooltip.cm-tooltip-autocomplete > ul {
	max-height: 14rem;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.k-code-input .cm-tooltip.cm-tooltip-autocomplete > ul > li {
	padding: var(--spacing-1) var(--spacing-2);
}
.k-code-input .cm-tooltip-autocomplete ul li[aria-selected] {
	color: var(--color-white);
	background: var(--color-blue-700);
}
.k-code-input .cm-completionDetail {
	font-family: var(--font-sans);
	font-style: normal;
	opacity: 0.65;
}

/* Colors of the code */
.cm-code-comment {
	color: var(--code-theme-comment);
}
.cm-code-punctuation {
	color: var(--code-theme-punctuation);
}
.cm-code-tag {
	color: var(--code-theme-tag);
}
.cm-code-attribute {
	color: var(--code-theme-attribute);
}
.cm-code-property {
	color: var(--code-theme-property);
}
.cm-code-string {
	color: var(--code-theme-string);
}
.cm-code-number {
	color: var(--code-theme-number);
}
.cm-code-keyword {
	color: var(--code-theme-keyword);
}
.cm-code-function {
	color: var(--code-theme-function);
}
.cm-code-variable {
	color: var(--code-theme-variable);
}
/* a placeholder has one color, whatever the code around it is */
.cm-code-placeholder {
	background: color-mix(in srgb, var(--code-theme-placeholder) 12%, transparent);
	border-radius: var(--rounded-sm);
}
.cm-code-placeholder,
.cm-code-placeholder * {
	color: var(--code-theme-placeholder);
}
.cm-code-error,
.cm-code-error * {
	color: var(--code-theme-error);
	text-decoration: underline wavy;
	text-underline-offset: 0.2em;
}

/* Input context */
.k-input[data-type="code"] {
	align-items: stretch;
	line-height: inherit;
}
</style>
