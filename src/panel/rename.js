import { syntaxTree } from "@codemirror/language";
import { EditorState, StateField } from "@codemirror/state";

/**
 * The names of the opening and closing tag at the cursor, that one first
 */
const pairAt = (state) => {
	const { ranges, main } = state.selection;

	if (ranges.length > 1) {
		return null;
	}

	for (const side of [-1, 1]) {
		const name = syntaxTree(state).resolveInner(main.head, side);

		if (name.name !== "TagName" || main.from < name.from || main.to > name.to) {
			continue;
		}

		const tag = name.parent;
		const other = { OpenTag: "CloseTag", CloseTag: "OpenTag" }[tag.name];
		const partner = tag.parent?.getChild(other)?.getChild("TagName");

		if (
			partner &&
			state.sliceDoc(name.from, name.to) ===
				state.sliceDoc(partner.from, partner.to)
		) {
			return [name, partner].map(({ from, to }) => ({ from, to }));
		}
	}

	return null;
};

/**
 * The pair that is being edited. It starts when the cursor is put into a
 * name, not while a new tag is typed, which has no end of its own yet.
 */
const pair = StateField.define({
	create: () => null,
	update(value, transaction) {
		const { changes, docChanged, state } = transaction;

		if (docChanged === false) {
			return transaction.selection ? pairAt(state) : value;
		}

		const { main, ranges } = state.selection;
		const [own, partner] =
			value?.map(({ from, to }) => ({
				from: changes.mapPos(from, -1),
				to: changes.mapPos(to, 1)
			})) ?? [];

		return own && ranges.length === 1 && main.from >= own.from && main.to <= own.to
			? [own, partner]
			: null;
	}
});

/**
 * Changes both names of a pair of tags together
 */
const rename = EditorState.transactionFilter.of((transaction) => {
	const value = transaction.startState.field(pair, false);

	if (
		!value ||
		transaction.docChanged === false ||
		(transaction.isUserEvent("input") === false &&
			transaction.isUserEvent("delete") === false)
	) {
		return transaction;
	}

	const [own, partner] = value;
	const changes = [];
	let isName = true;

	transaction.changes.iterChanges((from, to, _from, _to, text) => {
		isName =
			isName &&
			from >= own.from &&
			to <= own.to &&
			/^[\w:-]*$/.test(text.toString());

		changes.push({
			from: partner.from + from - own.from,
			to: partner.from + to - own.from,
			insert: text
		});
	});

	return isName ? [transaction, { changes }] : transaction;
});

export default [pair, rename];
