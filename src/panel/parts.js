import { countColumn, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType } from "@codemirror/view";
import { printsSnippet, read } from "./tags.js";

/**
 * Tags of a code that print a snippet, in their order
 */
export const places = (code, placeholders, snippets) =>
	read(code, placeholders, snippets).tags.filter(
		(tag) => !tag.isNested && printsSnippet(tag, snippets)
	);

/**
 * Names of the snippets that a code prints, also through other snippets
 */
export const printed = (code, placeholders, snippets, names = new Set()) => {
	for (const { name } of places(code, placeholders, snippets)) {
		if (names.has(name) === false) {
			names.add(name);
			printed(
				snippets.find((snippet) => snippet.name === name).code,
				placeholders,
				snippets,
				names
			);
		}
	}

	return names;
};

const refresh = StateEffect.define();

const icon = (icons, name) =>
	`<svg aria-hidden="true" class="k-icon"><use href="${icons}#icon-${name}" /></svg>`;

const element = (tag, className, { dataset = {}, ...properties } = {}) => {
	const node = document.createElement(tag);

	node.className = className;
	Object.assign(node, properties);
	Object.assign(node.dataset, dataset);

	return node;
};

/**
 * The arrow in front of a tag that prints a snippet
 */
class ToggleWidget extends WidgetType {
	constructor(parts, key, name, isOpen, isLoop) {
		super();
		this.parts = parts;
		this.key = key;
		this.name = name;
		this.isOpen = isOpen;
		this.isLoop = isLoop;
	}

	eq(other) {
		return (
			other.parts === this.parts &&
			other.key === this.key &&
			other.isOpen === this.isOpen &&
			other.isLoop === this.isLoop
		);
	}

	toDOM(view) {
		const { icons, phrases } = this.parts.options;
		const label = this.parts.options.snippet(this.name).label;
		const button = element("button", "cm-code-part-toggle", {
			type: "button",
			disabled: this.isLoop,
			title: this.isLoop
				? phrases.loop
				: `${label}: ${this.isOpen ? phrases.fold : phrases.unfold}`
		});

		button.setAttribute("aria-expanded", String(this.isOpen));
		button.innerHTML = icon(icons, this.isOpen ? "angle-down" : "angle-right");
		// keeps the cursor where it is
		button.addEventListener("mousedown", (event) => event.preventDefault());
		button.addEventListener("click", () => this.parts.toggle(this.key, view));

		return button;
	}

	ignoreEvent() {
		return true;
	}
}

/**
 * An open snippet below the line of its tag, see `Parts::mount()`
 */
class PartWidget extends WidgetType {
	constructor(parts, key, name, ancestors, indent) {
		super();
		this.parts = parts;
		this.key = key;
		this.name = name;
		this.ancestors = ancestors;
		this.indent = indent;
	}

	eq(other) {
		return other.parts === this.parts && other.key === this.key && other.indent === this.indent;
	}

	toDOM() {
		const dom = this.parts.mount(this.key, this.name, this.ancestors);

		dom.style.setProperty("--indent", this.indent);

		return dom;
	}

	// keeps the editor where only the indentation changed
	updateDOM(dom) {
		if (dom.dataset.key !== this.key) {
			return false;
		}

		dom.style.setProperty("--indent", this.indent);

		return true;
	}

	get estimatedHeight() {
		return this.parts.hosts.get(this.key)?.height ?? -1;
	}

	ignoreEvent() {
		return true;
	}

	// the editor stays while CodeMirror leaves the part out of view
	destroy() {}
}

/**
 * Snippets inside the code that prints them. A tag that prints a snippet
 * has an arrow in front, which opens the snippet below its line as an
 * editor of its own, with its own line numbers, as it is a file of its own.
 * It is closed at first. A snippet inside itself cannot be opened.
 *
 * Only the editor that is used takes over what it typed: the code of the
 * field is never written back into the editor that has the focus.
 *
 * Options:
 * - `create(parent, options)`: an editor for a snippet, see `editor.js`
 * - `snippet(name)`: its `label`, `code`, whether it `isOwn` or `isLocked`,
 *   and whether it can be taken over (`canChange`) or reset (`canReset`)
 * - `change(name)`, `reset(name)`: the buttons of a snippet
 * - `scope(name, editor)`: the snippet that is being edited
 * - `released(editor)`: an editor that is gone
 * - `placeholders()`, `snippets()`: those of the field
 * - `icons`, `phrases`
 */
export class Parts {
	constructor(options) {
		this.options = options;
		this.hosts = new Map();
		this.opened = new Set();
		this.views = new Set();
		this.sizes = new ResizeObserver((entries) => {
			for (const { target } of entries) {
				const host = this.hosts.get(target.dataset.key);

				if (host && target.offsetHeight > 0) {
					host.height = target.offsetHeight;
				}
			}
		});
	}

	/**
	 * The parts of an editor. `parent` is the key of the part that it
	 * belongs to, `ancestors` the names of all parts around it.
	 */
	extension(parent = "", ancestors = []) {
		const decorate = (state) => {
			const code = state.doc.toString();
			const placeholders = this.options.placeholders();
			const snippets = this.options.snippets();
			const counts = {};
			const keys = [];
			const ranges = [];

			for (const { name, from, to } of places(code, placeholders, snippets)) {
				counts[name] = (counts[name] ?? 0) + 1;

				const key = `${parent}/${name}#${counts[name]}`;
				const isLoop = ancestors.includes(name);
				const isOpen = isLoop === false && this.opened.has(key);

				ranges.push(
					Decoration.widget({
						side: -1,
						widget: new ToggleWidget(this, key, name, isOpen, isLoop)
					}).range(from)
				);

				if (isOpen) {
					const line = state.doc.lineAt(to);
					const indent = countColumn(line.text.match(/^\s*/)[0], state.tabSize);

					keys.push(key);
					ranges.push(
						Decoration.widget({
							block: true,
							side: 1,
							widget: new PartWidget(this, key, name, ancestors, indent)
						}).range(line.to)
					);
				}
			}

			queueMicrotask(() => this.keep(parent, keys));

			return Decoration.set(ranges, true);
		};

		return [
			StateField.define({
				create: decorate,
				update: (value, { docChanged, effects, state }) =>
					docChanged || effects.some((effect) => effect.is(refresh))
						? decorate(state)
						: value,
				provide: (field) => EditorView.decorations.from(field)
			}),
			ViewPlugin.define((view) => {
				this.views.add(view);

				return { destroy: () => this.views.delete(view) };
			})
		];
	}

	/**
	 * Opens or closes a snippet. An open one is the one in use.
	 */
	toggle(key, view) {
		if (this.opened.delete(key) === false) {
			this.opened.add(key);
		}

		view.dispatch({ effects: refresh.of(null) });

		const host = this.hosts.get(key);

		if (host?.editor) {
			this.options.scope(host.name, host.editor);
		}
	}

	/**
	 * Opens the first place of a snippet in an editor, e.g. to show
	 * a placeholder inside it
	 */
	reveal(name, view) {
		const parent = [...this.hosts.values()].find((host) => host.editor?.view === view)?.key ?? "";
		const key = `${parent}/${name}#1`;

		if (this.opened.has(key) === false) {
			this.toggle(key, view);
		}

		return this.hosts.get(key)?.editor ?? null;
	}

	/**
	 * The part of a key, with its editor
	 */
	mount(key, name, ancestors, parent = key.slice(0, key.lastIndexOf("/"))) {
		let host = this.hosts.get(key);

		if (host === undefined) {
			host = this.create(key, name, ancestors, parent);
			this.hosts.set(key, host);
			this.sizes.observe(host.dom);
		}

		// it may come back after CodeMirror left it out of view
		queueMicrotask(() => host.editor?.view.requestMeasure());

		return host.dom;
	}

	create(key, name, ancestors, parent) {
		const { icons, phrases } = this.options;
		const snippet = this.options.snippet(name);
		const dom = element("div", "cm-code-part", { dataset: { key } });
		const header = element("div", "cm-code-part-header");
		const label = element("span", "cm-code-part-label", { textContent: snippet.label });
		const state = element("span", "cm-code-part-state");
		const change = element("button", "cm-code-part-button", { type: "button" });
		const reset = element("button", "cm-code-part-button", { type: "button" });
		const body = element("div", "cm-code-part-body");
		const host = { dom, key, name, parent, state, change, reset, isLocked: snippet.isLocked };

		dom.style.setProperty("--level", ancestors.length + 1);
		change.innerHTML = icon(icons, "edit");
		change.append(element("span", "", { textContent: phrases.change }));
		reset.innerHTML = icon(icons, "undo");
		reset.append(element("span", "", { textContent: phrases.reset }));
		change.addEventListener("click", () => this.options.change(name));
		reset.addEventListener("click", () => this.options.reset(name));
		// also a locked editor, which cannot have the focus, is the one in use
		dom.addEventListener("mousedown", (event) => {
			if (event.target.closest(".cm-code-part") === dom) {
				this.options.scope(name, host.editor);
			}
		});

		header.append(label, state, change, reset);
		dom.append(header, body);

		host.editor = this.options.create(body, {
			name,
			value: snippet.code,
			disabled: snippet.isLocked,
			extensions: this.extension(key, [...ancestors, name]),
			onFocus: () => this.options.scope(name, host.editor)
		});

		this.update(host);

		return host;
	}

	/**
	 * Takes over the snippets of the field, such as after a change
	 */
	refresh() {
		for (const host of this.hosts.values()) {
			this.update(host);
		}

		for (const view of this.views) {
			view.dispatch({ effects: refresh.of(null) });
		}
	}

	update(host) {
		const { phrases } = this.options;
		const snippet = this.options.snippet(host.name);

		host.state.textContent = snippet.isOwn
			? phrases.own
			: snippet.isLocked && snippet.code !== ""
				? phrases.inherited
				: "";
		host.change.hidden = snippet.canChange !== true;
		host.reset.hidden = snippet.canReset !== true;
		host.dom.dataset.locked = String(snippet.isLocked);

		// what was typed right now is already there
		if (host.editor.view.hasFocus === false) {
			host.editor.replace(snippet.code);
		}

		if (host.isLocked !== snippet.isLocked) {
			host.isLocked = snippet.isLocked;
			host.editor.lock(snippet.isLocked);
		}
	}

	/**
	 * Removes the parts of an editor that it no longer shows
	 */
	keep(parent, keys) {
		for (const host of [...this.hosts.values()]) {
			if (host.parent === parent && keys.includes(host.key) === false) {
				this.release(host.key);
			}
		}
	}

	release(key) {
		for (const [other, host] of [...this.hosts]) {
			if (other === key || other.startsWith(`${key}/`)) {
				this.sizes.unobserve(host.dom);
				host.editor.view.destroy();
				this.hosts.delete(other);
				this.options.released?.(host.editor);
			}
		}
	}

	destroy() {
		for (const key of [...this.hosts.keys()]) {
			this.release(key);
		}

		this.sizes.disconnect();
	}
}
