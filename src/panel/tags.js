/**
 * Reads the placeholders of a code, with the same rules as `Template` and
 * `Placeholders` in PHP
 */
const TAG = /\{\{\s*([#^/>]?)\s*([a-z][\w-]*(?:\.[\w-]+)*)((?:\s*\|\s*[a-z][\w-]*(?:\(\s*"[^"]*"\s*\))?)*)\s*\}\}/gi;

/**
 * Names of the formats after a pipe, `{{ date | long }}`, see `Filters`
 */
const filtersOf = (source = "") =>
	[...source.matchAll(/\|\s*([a-z][\w-]*)/gi)].map(([, name]) => name);

const named = (items, name) => items.find((item) => item.name === name);

/**
 * Whether a tag prints a snippet: `{{> name }}`, or a placeholder with
 * fields that has a snippet of its name
 */
export const printsSnippet = ({ definition, name, sign }, snippets) =>
	(sign === ">" || (sign === "" && definition?.fields?.length > 0)) &&
	named(snippets, name) !== undefined;

/**
 * Looks for a name in the sections around it first, from the inside.
 * `section` is the one whose fields have it.
 */
const find = (name, sections, placeholders) => {
	const [first, ...rest] = name.split(".");
	const inner = [...sections].reverse();
	const scopes = [
		...inner.map(({ definition }) => definition?.fields ?? []),
		placeholders
	];

	for (const [index, scope] of scopes.entries()) {
		let definition = named(scope, first);

		if (!definition) {
			continue;
		}

		for (const key of rest) {
			definition = definition?.list
				? undefined
				: named(definition?.fields ?? [], key);
		}

		return { definition, isInner: index < sections.length, section: inner[index] };
	}

	return { isInner: false };
};

/**
 * All placeholders with their position, and the sections open at the end.
 * Those of a snippet follow its tag and have the position of it, also those
 * of a placeholder with fields that prints its snippet for each entry, as
 * a section does.
 *
 * - `isKnown`: whether the name exists and the section has both ends
 * - `filters`: the names of its formats
 * - `isNested`: whether it comes from a snippet, `snippet` has its name
 * - `counts`: whether it counts as used. One inside its own section
 *   belongs to that one
 * - `path`: the name from the top, `rows.cell` for a field in a section
 * - `end`: where a section ends, on both of its tags
 */
export const read = (code, placeholders, snippets = [], around = []) => {
	const sections = [...around];
	const tags = [];

	const nest = (tag, snippet, scope) => {
		const others = snippets.filter((item) => item !== snippet);
		const inner = read(snippet.code, placeholders, others, scope);

		tags.push(
			...inner.tags.map((nested) => ({
				...nested,
				from: tag.from,
				to: tag.to,
				isNested: true,
				snippet: snippet.name
			}))
		);
	};

	for (const match of code.matchAll(TAG)) {
		const [source, sign, name, filters] = match;
		const tag = {
			from: match.index,
			to: match.index + source.length,
			sign,
			name,
			filters: filtersOf(filters),
			root: name.split(".")[0]
		};

		tags.push(tag);

		if (sign === ">") {
			const snippet = named(snippets, name);

			tag.isKnown = snippet !== undefined;
			tag.isSnippet = true;

			if (snippet) {
				nest(tag, snippet, sections);
			}

			continue;
		}

		if (sign === "/") {
			tag.isKnown =
				sections.length > around.length && sections.at(-1).name === name;

			if (tag.isKnown) {
				const section = sections.pop();
				section.isKnown = section.definition !== undefined;
				section.end = tag.end = tag.to;
				tag.start = section.from;
			}

			continue;
		}

		const { definition, isInner, section } = find(name, sections, placeholders);

		tag.definition = definition;
		tag.isInner = isInner;
		tag.path = isInner ? `${section.path}.${name}` : name;
		tag.counts =
			definition !== undefined &&
			isInner === false &&
			sign !== "^" &&
			sections.some(({ root, isInner }) => !isInner && root === tag.root) ===
				false;
		// a section is known once its end is found
		tag.isKnown = definition !== undefined && sign === "";

		if (sign !== "") {
			sections.push(tag);
			continue;
		}

		// one with fields prints its snippet for each entry, as a section,
		// where it counts once
		const snippet = printsSnippet(tag, snippets) ? named(snippets, name) : undefined;

		if (snippet) {
			nest(tag, snippet, [...sections, tag]);
		}
	}

	return { sections, tags };
};

/**
 * What the code already has, for the buttons above it: the path of each
 * value, such as `title` or `sender.name`, and `>name` for a snippet. Those
 * in a snippet count where the code prints it. A placeholder with fields
 * that is no list is there as a whole only where it prints its snippet.
 * Its section is only the place of its fields, which count on their own.
 */
export const used = (code, placeholders, snippets = []) => {
	const paths = new Set();

	for (const tag of read(code, placeholders, snippets).tags) {
		const { definition, sign } = tag;
		const hasFields = definition?.list !== true && definition?.fields?.length > 0;

		if (tag.isSnippet) {
			if (tag.isKnown) {
				paths.add(`>${tag.name}`);
			}
		} else if (definition && (sign === "" || sign === "#")) {
			if (hasFields === false || (sign === "" && printsSnippet(tag, snippets))) {
				paths.add(tag.path);
			}
		}
	}

	return paths;
};
