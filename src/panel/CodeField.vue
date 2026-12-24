<template>
	<k-field
		v-bind="$props"
		:class="['k-code-field', $attrs.class]"
		:counter="false"
		:input="id"
		:style="$attrs.style"
	>
		<!-- also for code that equals the one above, as it stops following it -->
		<template v-if="inherit && code && !disabled" #options>
			<k-button
				:text="$t('grommasdietz.field-code.inherit.reset')"
				icon="undo"
				size="xs"
				variant="filled"
				@click="reset"
			/>
		</template>
		<k-input
			v-bind="$props"
			ref="input"
			:class-source="classSource"
			type="code"
			@input="$emit('input', $event)"
			@submit="$emit('submit', $event)"
		/>
	</k-field>
</template>

<script>
const isParts = (value) => value !== null && typeof value === "object";

/**
 * A field for code. Its props are those of a textarea, with the ones
 * of `CodeField` in PHP. With `editSnippets`, the value has the `code`
 * and the changed `snippets`.
 */
export default {
	extends: "k-textarea-field",
	props: {
		check: String,
		classes: String,
		editSnippets: Boolean,
		editorUrl: String,
		files: Array,
		filters: Array,
		formData: Object,
		inherit: String,
		inspect: String,
		language: String,
		library: String,
		lineNumbers: Boolean,
		placeholders: Array,
		snippets: Array,
		theme: Object,
		value: [String, Object]
	},
	emits: ["input", "submit"],
	computed: {
		/**
		 * The code of the other field, with its snippets
		 */
		classSource() {
			const source = this.formData?.[this.classes];

			return isParts(source)
				? [source.code, ...Object.values(source.snippets ?? {})].join("\n")
				: source;
		},
		code() {
			return isParts(this.value) ? this.value.code : this.value;
		}
	},
	methods: {
		/**
		 * Follows the code above again, the snippets stay as they are
		 */
		reset() {
			this.$emit("input", isParts(this.value) ? { ...this.value, code: "" } : "");
		}
	}
};
</script>
