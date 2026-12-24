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
			v-if="hasPlaceholders && !isLocked"
			:code="own.code"
			:placeholders="placeholders"
			:snippets="allSnippets"
			@insert="(text, isBlock) => target()?.insert(text, isBlock)"
		/>
		<p v-if="isInherited" class="k-code-input-inherited">
			{{ $t("grommasdietz.field-code.inherit") }}
			<k-button
				v-if="!disabled"
				:text="$t('grommasdietz.field-code.inherit.change')"
				icon="edit"
				size="xs"
				variant="filled"
				@click="change"
			/>
		</p>
		<k-box v-if="isFailed" :text="$t('grommasdietz.field-code.failed')" icon="alert" theme="negative" />
		<div ref="editor" class="k-code-input-editor"></div>
		<!-- the same for each snippet open inside the code, see `parts.js` -->
		<Teleport v-for="part in openParts" :key="part.key" :to="part.bar">
			<k-code-placeholders
				v-if="hasPlaceholders && !part.isLocked"
				:code="part.code"
				:is-list="part.isList"
				:label="part.label"
				:placeholders="part.placeholders"
				:snippets="part.snippets"
				:with-snippets="false"
				@insert="(text, isBlock) => editorOf(part.key).insert(text, isBlock)"
			/>
		</Teleport>
	</div>
</template>

<script>
import { markRaw } from "vue";
import { hide, show } from "./overlay.js";

/**
 * Loads CodeMirror with the first field, browsers keep the module after that.
 * With `pnpm run dev`, it comes from the development server.
 */
const load = (url) =>
	import.meta.env.DEV ? import("../editor.js") : import(/* @vite-ignore */ url);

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
 * The buttons above the code are the placeholders and snippets that it
 * does not have yet, see `CodePlaceholders`. They insert where the cursor
 * was last, also in an open snippet. The snippet of a list has its own
 * buttons above its code, for the fields of each entry. Locked code has
 * none, as it cannot take any.
 *
 * The editor that has the focus keeps what it shows: the value that comes
 * back from the Panel is not written into it. An emptied code or snippet
 * therefore stays empty while it is edited. The code follows the one above
 * again once it is left, a snippet once it is saved.
 */
export default {
	inheritAttrs: false,
	props: {
		autofocus: Boolean,
		// `email` marks what mail apps do not support, see `email.js`
		check: String,
		// code with the class names to suggest, from another field
		classSource: String,
		disabled: Boolean,
		// URL of `assets/index.js` with CodeMirror
		editorUrl: String,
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
			// whether the editor could not be loaded
			isFailed: false,
			// the snippets that are open inside the code, see `parts.js`
			opened: []
		};
	},
	computed: {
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
		hasPlaceholders() {
			return (this.placeholders.length > 0 || this.snippets.length > 0) && !this.disabled;
		},
		isInherited() {
			return !this.own.code && Boolean(this.inherit) && !this.isEditing;
		},
		isLocked() {
			return this.disabled || this.isInherited;
		},
		/**
		 * The open snippets with their placeholders, where `bar` is the
		 * element for them
		 */
		openParts() {
			return this.opened.map(({ bar, key, name }) => ({
				...this.part(name),
				bar,
				isList: this.ownerOf(name)?.list === true,
				key,
				name,
				placeholders: this.partPlaceholders(name),
				snippets: this.snippetsFor(name)
			}));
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

			// a snippet that was taken over, once it can have the focus
			const host = this.changing && this.parts?.hosts.get(this.changing);

			if (host && host.isLocked === false) {
				this.changing = null;
				host.editor.view.focus();
			}
		},
		code(code) {
			// what was typed right now is already there
			if (this.editor?.view.hasFocus === false) {
				this.editor.replace(code);
			}
		},
		disabled() {
			this.parts?.refresh();
		},
		isLocked(isLocked) {
			this.editor?.lock(isLocked);

			// an emptied code shows the one above again once it is left
			if (isLocked) {
				this.editor?.replace(this.code);
			}
		}
	},
	created() {
		// not reactive, as Vue would wrap all objects of the editors, which are
		// there once CodeMirror is loaded
		this.editor = null;
		this.parts = null;
		// the key of the editor with the cursor, "" for the code itself
		this.cursor = "";
		// the snippet to focus once it is taken over
		this.changing = null;
		// what had the focus when the field should get it, before it was loaded
		this.focused = null;
	},
	async mounted() {
		if (this.autofocus) {
			this.focus();
		}

		let modules;

		try {
			modules = await load(this.editorUrl);
		} catch (error) {
			window.console.error(error);
			this.isFailed = true;
			return;
		}

		// the form can be closed again by now
		if (this.$refs.editor) {
			this.create(modules);
		}
	},
	beforeUnmount() {
		this.parts?.destroy();
		this.editor?.view.destroy();
	},
	methods: {
		/**
		 * Takes over the inherited code to change it
		 */
		async change() {
			this.emitValue(this.inherit, this.own.snippets);
			await this.$nextTick();
			this.editor?.view.focus();
		},
		/**
		 * Takes over the inherited code of a snippet to change it. It gets
		 * the focus once the Panel has the new value, see `allSnippets`.
		 */
		changePart({ code, key, name }) {
			this.changing = key;
			this.emitValue(this.own.code, { ...this.own.snippets, [name]: code });
		},
		/**
		 * Creates the editor, and with `editSnippets` the ones of the snippets
		 */
		create({ createEditor, Parts }) {
			if (this.editSnippets) {
				this.parts = new Parts({
					change: ({ key, name }) => this.changePart({ code: this.part(name).code, key, name }),
					create: (parent, { key, name, ...options }) =>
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
							onFocus: () => {
								this.cursor = key;
							},
							placeholder: null,
							placeholders: () => this.partPlaceholders(name),
							snippets: () => this.snippetsFor(name)
						}),
					created: ({ bar, key, name }) => {
						// the element stays as it is, Vue only puts the buttons into it
						this.opened.push(markRaw({ bar, key, name }));
					},
					icons: this.$panel.urls.icons,
					phrases: {
						fold: this.$t("grommasdietz.field-code.fold"),
						loop: this.$t("grommasdietz.field-code.part.loop"),
						change: this.$t("grommasdietz.field-code.inherit.change"),
						inherited: this.$t("grommasdietz.field-code.part.inherited"),
						own: this.$t("grommasdietz.field-code.part.own"),
						reset: this.$t("grommasdietz.field-code.inherit.reset"),
						unfold: this.$t("grommasdietz.field-code.unfold")
					},
					placeholders: () => this.placeholders,
					released: ({ key }) => {
						this.opened = this.opened.filter((part) => part.key !== key);
					},
					reset: (name) => {
						const { [name]: removed, ...snippets } = this.own.snippets;

						this.emitValue(this.own.code, snippets);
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
					this.cursor = "";
					this.isEditing = this.isLocked === false;
				},
				value: this.code
			});

			// unless something else got the focus in the meantime
			if (this.focused !== null && this.focused === this.$el.ownerDocument.activeElement) {
				this.focus();
			}
		},
		/**
		 * The editor of the code, "", or of an open snippet
		 */
		editorOf(key) {
			return key === "" ? this.editor : (this.parts?.hosts.get(key)?.editor ?? null);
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
		/**
		 * Kirby calls this for each click into the field, also into an open
		 * snippet or onto a button. The focus stays where it is inside the
		 * field, otherwise a snippet could not keep the cursor.
		 */
		focus() {
			const active = this.$el.ownerDocument.activeElement;

			if (active && active !== this.$el.ownerDocument.body && this.$el.contains(active)) {
				return;
			}

			this.focused = active;
			this.editor?.view.focus();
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
		/**
		 * Options of all editors
		 */
		options() {
			return {
				classes: () => [this.classSource, this.library].join("\n"),
				email: this.check === "email"
					? (name, clients) => this.$t(`grommasdietz.field-code.email.${name}`, { clients })
					: null,
				files: () => this.files,
				filters: () => this.filters,
				icons: this.$panel.urls.icons,
				inspect: this.inspect,
				language: this.language,
				lineNumbers: this.lineNumbers,
				onSubmit: () => this.$emit("submit"),
				// one for the Panel, also used by other plugins
				overlay: { hide, show },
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
		 * The placeholder with fields that prints a snippet of its name
		 */
		ownerOf(name) {
			return this.placeholders.find((placeholder) => placeholder.name === name && placeholder.fields?.length > 0);
		},
		/**
		 * Placeholders for a snippet: none is required, as in
		 * `Placeholders::forSnippets()`. The snippet of a list or of a
		 * placeholder with fields prints an entry, so only its fields have
		 * buttons and come first, as they do in `Template`. The others are
		 * suggested, the buttons above the code have them. Another snippet
		 * can be anywhere, so it also knows the fields of all lists.
		 */
		partPlaceholders(name) {
			const loose = (placeholder, options) => ({ ...placeholder, multiple: true, required: false, ...options });
			const fields = this.ownerOf(name)?.fields ?? [];
			const names = fields.map((field) => field.name);
			const others = fields.length > 0
				? []
				: this.placeholders
						.filter(({ list }) => list)
						.flatMap(({ fields }) => fields)
						.filter((field, index, all) => all.findIndex(({ name }) => name === field.name) === index);

			return [
				...fields.map((field) => loose(field, { isField: true })),
				...[...this.placeholders, ...others]
					.filter((placeholder, index, all) => names.includes(placeholder.name) === false && all.findIndex(({ name }) => name === placeholder.name) === index)
					.map((placeholder) => loose(placeholder, { hidden: true }))
			];
		},
		phrases() {
			const t = (key) => this.$t(`grommasdietz.field-code.search.${key}`);

			return {
				Find: t("find"),
				Replace: t("replace"),
				all: t("all"),
				"by word": t("word"),
				close: t("close"),
				fold: this.$t("grommasdietz.field-code.fold"),
				"match case": t("case"),
				next: t("next"),
				previous: t("previous"),
				regexp: t("regexp"),
				replace: t("replace"),
				"replace all": t("replace.all"),
				unfold: this.$t("grommasdietz.field-code.unfold")
			};
		},
		snippetsFor(name) {
			return this.allSnippets.filter((snippet) => snippet.name !== name);
		},
		/**
		 * The editor where the buttons above the code insert: the one that
		 * had the cursor last, unless it is gone or locked
		 */
		target() {
			const editor = this.editorOf(this.cursor);
			const isLocked = this.parts?.hosts.get(this.cursor)?.isLocked === true;

			return editor && !isLocked ? editor : this.editor;
		}
	}
};
</script>

<style>
.k-code-input {
	--code-input-min: 5rem;
	/* leaves room for the header, so the placeholders always stay in view */
	--code-input-max: calc(100vh - 12rem);

	display: flex;
	flex-direction: column;
	/* the size of the field, as long as there is room for it. A larger
	   one would cut off the end of the code. */
	min-height: min(var(--code-input-min), var(--code-input-max));
	max-height: var(--code-input-max);
	color: var(--code-theme-text);
	background: var(--code-theme-background);
	border-radius: var(--input-rounded);
	overflow: hidden;
}
/*
  In the form next to Kirby's preview, the field fits below the header, so
  the form does not scroll: 3.5rem for the header of the view and 0.75rem
  below it, 2.25rem and two borders for the form's own header, and the
  form's padding of 1.5rem and 3rem around the label of 2rem.
*/
.k-preview-form-body .k-code-input {
	--code-input-max: calc(100vh - 13rem - 2px);
}
/* narrower, the preview is above the form, each with half of the height */
@media screen and (width < 60rem) {
	.k-preview-view-grid:has(.k-preview-browser) .k-preview-form-body .k-code-input {
		--code-input-max: calc(50vh - 11.25rem - 2px);
	}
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
/* the editor fills the field below the bars above it */
.k-code-input-editor {
	display: flex;
	flex: 1 1 auto;
	flex-direction: column;
	min-height: 0;
}
.k-code-input .cm-editor {
	min-height: 0;
	flex: 1 1 auto;
	line-height: 1.6;
}
.k-code-input .cm-editor.cm-focused {
	outline: 0;
}
.k-code-input .cm-scroller {
	flex: 1 1 auto;
	min-height: 0;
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
.cm-code-part-header[hidden] {
	display: none;
}
.cm-code-part-state {
	margin-inline-end: auto;
	opacity: 0.6;
}
/* the placeholders of a snippet, as above the code itself */
.cm-code-part-bar {
	font-family: var(--font-sans);
}
.cm-code-part-bar > .k-code-placeholders {
	padding-inline-start: var(--spacing-3);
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

/* What a check found: missing in some mail apps, or there only in part */
.k-code-input .cm-lintRange {
	padding-bottom: 0;
	background: none;
	text-decoration: underline wavy var(--color-orange-500);
	text-decoration-skip-ink: none;
	text-underline-offset: 0.2em;
}
.k-code-input .cm-lintRange-info {
	text-decoration: underline dotted var(--color-blue-500);
}
.k-code-input .cm-lintRange-active {
	background: color-mix(in srgb, var(--color-orange-500) 16%, transparent);
}
.k-code-input .cm-lintPoint::after {
	border-bottom-color: var(--color-orange-500);
}
.k-code-input .cm-tooltip .cm-tooltip-section:not(:first-child) {
	border-top: 0;
}
.k-code-input .cm-tooltip-lint {
	max-width: 24rem;
	padding: var(--spacing-1) 0;
}
.k-code-input .cm-diagnostic {
	margin: 0;
	padding: var(--spacing-1) var(--spacing-3);
	font-family: var(--font-sans);
	font-size: var(--text-xs);
	line-height: var(--leading-snug);
	border: 0;
}
.k-code-input .cm-diagnostic a {
	text-decoration: underline;
	white-space: nowrap;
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
