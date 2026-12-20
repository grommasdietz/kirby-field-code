import CodeField from "./panel/CodeField.vue";
import CodeInput from "./panel/CodeInput.vue";
import CodePlaceholders from "./panel/CodePlaceholders.vue";
import { hide, show } from "./panel/overlay.js";

window.panel.plugin("grommasdietz/field-code", {
	components: {
		"k-code-field": CodeField,
		"k-code-input": CodeInput,
		"k-code-placeholders": CodePlaceholders
	},
	// the boxes in the preview, for other plugins
	thirdParty: {
		codeInspect: { hide, show }
	}
});
