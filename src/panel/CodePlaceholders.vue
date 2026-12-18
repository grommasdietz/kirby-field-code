<template>
	<nav :aria-label="$t('grommasdietz.code.placeholders')" class="k-code-placeholders">
		<k-button
			v-if="scope"
			:text="$t('grommasdietz.code.nested', { name: scope })"
			:title="$t('grommasdietz.code.scope.leave')"
			class="k-code-placeholders-scope"
			icon="template"
			size="xs"
			theme="info"
			variant="filled"
			@click="$emit('leave')"
			@mousedown.prevent
		/>
		<div v-for="group in groups" :key="group.name" class="k-code-placeholders-group">
			<span class="k-code-placeholders-label">{{ group.label }}</span>
			<template v-for="item in group.items" :key="item.name">
				<k-button
					:dropdown="item.options.length > 0"
					:icon="item.icon"
					:theme="item.theme"
					:title="item.title"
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
import { read } from "./tags.js";

/**
 * One button for each placeholder and snippet, which also shows whether the
 * code has it: green where it is, orange where it is required and missing,
 * with a plus where a click inserts it
 *
 * They are in groups: the required ones, the fields of the list that a
 * snippet prints, the optional ones, and snippets of their own. Locked code
 * cannot take any, so it only lists those that it has.
 */
export default {
	props: {
		code: String,
		// shows where they are, but inserts nothing
		isLocked: Boolean,
		placeholders: Array,
		// label of the snippet that they are for
		scope: String,
		snippets: Array
	},
	emits: ["insert", "leave", "show"],
	computed: {
		/**
		 * The buttons in their groups, without empty groups
		 */
		groups() {
			const groups = [
				["required", this.$t("grommasdietz.code.required"), ({ required }) => required],
				["fields", this.$t("grommasdietz.code.fields", { name: this.scope }), ({ isField }) => isField],
				["optional", this.$t("grommasdietz.code.optional"), ({ isField, isSnippet, required }) => !required && !isField && !isSnippet],
				["snippets", this.$t("grommasdietz.code.snippets"), ({ isSnippet }) => isSnippet]
			];

			return groups
				.map(([name, text, filter]) => ({
					name,
					label: text,
					items: this.items.filter((item) => filter(item) && (!this.isLocked || item.tag))
				}))
				.filter(({ items }) => items.length > 0);
		},
		/**
		 * The placeholders, then the snippets without one
		 */
		all() {
			const names = this.placeholders.map(({ name }) => name);
			const snippet = (name) =>
				this.snippets.find((snippet) => snippet.name === name);

			return [
				...this.placeholders
					.filter(({ hidden }) => !hidden)
					.map((placeholder) => ({
						...placeholder,
						insert: `{{ ${placeholder.name} }}`,
						snippet: snippet(placeholder.name)
					})),
				...this.snippets
					.filter(({ name }) => !names.includes(name))
					.map((snippet) => ({
						...snippet,
						fields: [],
						insert: `{{> ${snippet.name} }}`,
						isSnippet: true,
						snippet
					}))
			];
		},
		items() {
			return this.all.map((item) => {
				const tag = this.used.get(item.insert);
				const isMissing = item.required && !tag;
				const canInsert = !this.isLocked && (!tag || item.multiple);
				const state = isMissing
					? this.$t("grommasdietz.code.required")
					: tag?.isNested
						? this.$t("grommasdietz.code.nested", { name: this.label(tag.snippet) })
						: canInsert
							? this.$t("grommasdietz.code.insert")
							: this.$t("grommasdietz.code.show");

				return {
					canInsert,
					icon: tag ? "check" : "add",
					insert: item.insert,
					isField: item.isField === true,
					isSnippet: item.isSnippet === true,
					label: item.label,
					required: item.required,
					name: item.insert,
					options: this.options(item, tag, canInsert),
					tag,
					// only the icon, if it is in a snippet
					theme: tag?.isNested
						? "positive-icon"
						: tag
							? "positive"
							: isMissing
								? "notice"
								: undefined,
					title: `${item.label}: ${state}`
				};
			});
		},
		/**
		 * The first place of each one in the code, where the code itself
		 * comes before its snippets
		 */
		used() {
			const used = new Map();
			const { tags } = read(this.code, this.placeholders, this.snippets);
			// the fields of the list of a snippet, inside its section
			const fields = new Set(this.placeholders.filter(({ isField }) => isField).map(({ name }) => name));

			for (const tag of tags) {
				const name = tag.isSnippet
					? tag.isKnown && `{{> ${tag.name} }}`
					: tag.counts
						? `{{ ${tag.root} }}`
						: tag.isInner && tag.isKnown && !tag.isNested && fields.has(tag.name) && `{{ ${tag.name} }}`;

				if (name && (used.has(name) === false || (used.get(name).isNested && !tag.isNested))) {
					used.set(name, tag);
				}
			}

			return used;
		}
	},
	methods: {
		label(name) {
			return this.snippets.find((snippet) => snippet.name === name)?.label ?? name;
		},
		onClick(item) {
			if (item.options.length > 0) {
				return this.$refs[item.name][0].toggle();
			}

			return item.canInsert
				? this.$emit("insert", item.insert)
				: this.$emit("show", item.tag);
		},
		/**
		 * One with a snippet or with fields has more than one action
		 */
		options({ fields, insert, list, name, snippet }, tag, canInsert) {
			const add = (code, text, icon = "add", isBlock = false) => ({
				click: () => this.$emit("insert", code, isBlock),
				icon,
				text
			});
			// those of a list only work inside its section
			const isOpen = !list || (tag?.sign === "#" && !tag.isNested);
			const inside =
				isOpen && !this.isLocked
					? fields.map((field) =>
							add(
								`{{ ${list ? field.name : `${name}.${field.name}`} }}`,
								field.label
							)
						)
					: [];
			const groups = [
				[
					tag && {
						click: () => this.$emit("show", tag),
						icon: "search",
						text: this.$t("grommasdietz.code.show")
					},
					canInsert &&
						snippet &&
						add(insert, this.$t("grommasdietz.code.insert"), "add", true),
					canInsert &&
						snippet?.code &&
						add(
							snippet.code.trim(),
							this.$t("grommasdietz.code.insert.markup"),
							"code",
							true
						)
				].filter(Boolean),
				inside,
				snippet?.options ?? []
			].filter((group) => group.length > 0);

			// a single action needs no menu
			return groups.flat().length > 1 || snippet?.options.length > 0
				? groups.flatMap((group, index) => (index ? ["-", ...group] : group))
				: [];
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
