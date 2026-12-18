/**
 * The elements of HTML in the order of the code, with the same rules as
 * `Template::mark()` in PHP: a comment, another tag that is no element, or
 * the name of an element with its attributes
 */
const ELEMENT =
	/<!--[\s\S]*?(?:-->|$)|<[!?/][^>]*>?|<([a-z][^\s/>]*)(?:[^>"']|"[^"]*"|'[^']*')*>?/gi;

// elements with text that has no tags
const RAW = ["script", "style", "textarea", "title"];

/**
 * Where each element starts, its index is its place in the code
 */
export const elements = (code) => {
	const starts = [];
	const pattern = new RegExp(ELEMENT);
	let match;

	while ((match = pattern.exec(code)) !== null) {
		const name = match[1];

		if (name === undefined) {
			continue;
		}

		starts.push(match.index);

		if (RAW.includes(name.toLowerCase())) {
			const end = code.toLowerCase().indexOf(`</${name.toLowerCase()}`, pattern.lastIndex);
			pattern.lastIndex = end === -1 ? code.length : end;
		}
	}

	return starts;
};

/**
 * The selector for the element that starts at a place in the code, see
 * `Template::mark()`
 */
export const marked = (source, index) => `[data-code="${source}:${index}"]`;

/**
 * Selects the outermost elements of a snippet
 */
export const snippet = (name) =>
	`[data-code^="${name}:"]:not([data-code^="${name}:"] *)`;
