import CodeField from "./panel/CodeField.vue";
import CodeInput from "./panel/CodeInput.vue";
import CodePlaceholders from "./panel/CodePlaceholders.vue";

window.panel.plugin("grommasdietz/code", {
	components: {
		"k-code-field": CodeField,
		"k-code-input": CodeInput,
		"k-code-placeholders": CodePlaceholders
	}
});
