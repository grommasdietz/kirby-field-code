import { EditorState } from "@codemirror/state";

/**
 * Suggests names of files in `src` and `url()`
 */
const BEFORE = /(\bsrc\s*=\s*["']|\burl\(\s*["']?)(?<name>[^"')\s]*)$/;

export default (files) => {
	const complete = (context) => {
		const line = context.state.doc.lineAt(context.pos);
		const match = context.state.sliceDoc(line.from, context.pos).match(BEFORE);

		return match === null
			? null
			: {
					from: context.pos - match.groups.name.length,
					options: files().map((label) => ({ label, type: "text", boost: 1 })),
					validFor: /^[^"')\s]*$/
				};
	};
	// the editor compares the function, so it has to stay the same
	const data = [{ autocomplete: complete }];

	return EditorState.languageData.of(() => data);
};
