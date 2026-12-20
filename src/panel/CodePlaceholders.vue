<template>
	<nav v-if="groups.length > 0" :aria-label="ariaLabel" class="k-code-placeholders">
		<div v-for="group in groups" :key="group.name" class="k-code-placeholders-group">
			<span class="k-code-placeholders-label">{{ group.label }}</span>
			<template v-for="item in group.items" :key="item.name">
				<k-button
					:dropdown="item.options.length > 0"
					:theme="item.theme"
					:title="item.title"
					icon="add"
					size="xs"
					variant="filled"
					@click="onClick(item)"
					@mousedown.prevent
				>
					{{ item.label }}
				</k-button>
				<k-dropdown
					v-if="item.options.length"
					:ref="item.name"
					:options="item.options"
				/>
			</template>
		</div>
	</nav>
</template>

<script>
import { used } from "./tags.js";

/**
 * A button for each placeholder and snippet that the code does not have
 * yet, also in a snippet that the code prints, and a click inserts it at
 * the cursor. Required ones are orange, so these are the ones missing. A
 * placeholder with fields, such as `sender`, keeps its button until the
 * code has all of them, and its menu has those still missing.
 *
 * They are in groups: the required ones, the fields of the snippet of a
 * list, the optional ones and snippets of their own.
 */
export default {
	props: {
		code: String,
		// for the snippet of a list: its fields are named for each entry
		isList: Boolean,
		// label of the snippet that they are for, for screen readers
		label: String,
		placeholders: Array,
		snippets: Array,
		// whether snippets of their own have buttons
		withSnippets: {
			type: Boolean,
			default: true
		}
	},
	emits: ["insert"],
	computed: {
		ariaLabel() {
			const text = this.$t("grommasdietz.field-code.placeholders");

			return this.label ? `${text}: ${this.label}` : text;
		},
		/**
		 * The buttons in their groups, without empty groups
		 */
		groups() {
			const groups = [
				["required", this.$t("grommasdietz.field-code.required"), ({ required }) => required],
				[
					"fields",
					this.$t(this.isList ? "grommasdietz.field-code.fields.each" : "grommasdietz.field-code.fields"),
					({ isField }) => isField
				],
				["optional", this.$t("grommasdietz.field-code.optional"), ({ isField, isSnippet, required }) => !required && !isField && !isSnippet],
				["snippets", this.$t("grommasdietz.field-code.snippets"), ({ isSnippet }) => isSnippet]
			];

			return groups
				.map(([name, text, filter]) => ({
					name,
					label: text,
					items: this.items.filter(filter)
				}))
				.filter(({ items }) => items.length > 0);
		},
		/**
		 * The placeholders, then the snippets without one, without those
		 * that the code has
		 */
		items() {
			const names = this.placeholders.map(({ name }) => name);
			const snippet = (name) => this.snippets.find((snippet) => snippet.name === name);
			const all = [
				...this.placeholders
					.filter(({ hidden }) => !hidden)
					.map((placeholder) => ({
						...placeholder,
						insert: `{{ ${placeholder.name} }}`,
						snippet: snippet(placeholder.name)
					})),
				...(this.withSnippets ? this.snippets : [])
					.filter(({ name }) => !names.includes(name))
					.map((snippet) => ({
						...snippet,
						fields: [],
						insert: `{{> ${snippet.name} }}`,
						isSnippet: true,
						snippet
					}))
			];

			return all
				.filter((item) => this.isUsed(item) === false)
				.map((item) => {
					const actions = this.actions(item);

					return {
						// a single action needs no menu
						action: actions.length === 1 ? actions[0] : null,
						isField: item.isField === true,
						isSnippet: item.isSnippet === true,
						label: item.label,
						name: item.insert,
						options: actions.length > 1 ? actions : [],
						required: item.required,
						theme: item.required ? "notice" : undefined,
						title: `${item.label}: ${this.$t(item.required ? "grommasdietz.field-code.required" : "grommasdietz.field-code.insert")}`
					};
				});
		},
		/**
		 * What the code has, also in its snippets, see `used()`
		 */
		used() {
			return used(this.code ?? "", this.placeholders, this.snippets);
		}
	},
	methods: {
		/**
		 * Whether the code has it: a snippet, a value or list, or each
		 * field of a placeholder with fields
		 */
		isUsed(item) {
			if (item.isSnippet) {
				return this.used.has(`>${item.name}`);
			}

			const fields = item.fields ?? [];

			return this.used.has(item.name) || (fields.length > 0 && item.list !== true && this.missing(item).length === 0);
		},
		/**
		 * The fields of a placeholder that the code does not have yet. Those
		 * of a list are in its snippet, not here.
		 */
		missing({ fields = [], list, name }) {
			return list ? [] : fields.filter((field) => this.used.has(`${name}.${field.name}`) === false);
		},
		onClick(item) {
			if (item.options.length > 0) {
				return this.$refs[item.name][0].toggle();
			}

			item.action?.click();
		},
		/**
		 * The ways to insert it, as options of a dropdown with lines between
		 * their groups. One with a snippet or with fields has more than one.
		 * The markup of a list or of fields needs its section, so that its
		 * fields work inside.
		 */
		actions({ fields = [], insert, list, name, snippet }) {
			const add = (code, text, icon = "add", isBlock = false) => ({
				click: () => this.$emit("insert", code, isBlock),
				icon,
				text
			});
			const markup = snippet?.code?.trim();
			const inside = this.missing({ fields, list, name }).map((field) => add(`{{ ${name}.${field.name} }}`, field.label));
			const groups = [
				snippet ? [add(insert, this.$t("grommasdietz.field-code.insert"), "add", true)] : [],
				markup
					? [
							add(
								fields.length > 0 ? `{{# ${name} }}\n${markup}\n{{/ ${name} }}` : markup,
								this.$t("grommasdietz.field-code.insert.markup"),
								"code",
								true
							)
						]
					: [],
				inside
			].filter((group) => group.length > 0);

			// one without snippet and fields inserts its name
			return groups.length > 0
				? groups.flatMap((group, index) => (index ? ["-", ...group] : group))
				: [add(insert, this.$t("grommasdietz.field-code.insert"))];
		}
	}
};
</script>

<style>
.k-code-placeholders {
	display: flex;
	flex-wrap: wrap;
	flex-shrink: 0;
	align-items: center;
	gap: var(--spacing-1) var(--spacing-3);
	max-height: 40%;
	padding: var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
	overflow-y: auto;
}
.k-code-placeholders-group {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1);
}
.k-code-placeholders-label {
	padding-inline-end: var(--spacing-1);
	color: var(--color-text-dimmed);
	font-size: var(--text-xs);
}
.k-code-placeholders .k-button {
	--button-padding: var(--spacing-1);
	font-size: var(--text-xs);
}
</style>
