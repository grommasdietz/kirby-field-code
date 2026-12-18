/**
 * Boxes over elements in the preview of Kirby, with the colors of the
 * developer tools of browsers: margin, border, padding and content. They
 * are in a layer of their own inside the frame, so a drawer covers them.
 */
const COLORS = {
	margin: "rgb(246 178 107 / 66%)",
	border: "rgb(255 229 153 / 66%)",
	padding: "rgb(147 196 125 / 55%)",
	content: "rgb(111 168 220 / 66%)"
};

// pixels of CSS in a millimeter
const MM = 96 / 25.4;

// more boxes would only slow the Panel down
const LIMIT = 500;

const STYLE = `
	.box { position: absolute; box-sizing: border-box; border-style: solid; }
	.label {
		position: absolute;
		display: flex;
		gap: 6px;
		max-width: calc(100% - 8px);
		padding: 3px 6px;
		color: #fff;
		font: 11px/16px ui-monospace, Menlo, monospace;
		white-space: nowrap;
		background: #000;
		border-radius: 3px;
		box-shadow: 0 2px 6px rgb(0 0 0 / 25%);
		overflow: hidden;
	}
	.name { color: #f0a7f5; }
	.name i { color: #9ecbff; font-style: normal; }
	.size, .count { color: #bbb; }
`;

let current = null;

const frame = () =>
	document.querySelector(".k-preview-browser-iframe.is-active")?.contentDocument ?? null;

const layer = (doc) => {
	let host = doc.querySelector("code-inspector");

	if (host === null) {
		host = doc.createElement("code-inspector");
		host.setAttribute(
			"style",
			"all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; contain: strict"
		);
		host.attachShadow({ mode: "open" });
		doc.documentElement.append(host);
	}

	return host.shadowRoot;
};

const select = (doc, { page, selector }) => {
	if (page) {
		return [doc.body];
	}

	try {
		return [...doc.querySelectorAll(selector)].filter(
			(element) => element.closest("code-inspector") === null
		);
	} catch {
		// a selector that is being written
		return [];
	}
};

/**
 * A rectangle with a frame of the given widths: top, right, bottom, left
 */
const box = (doc, { left, top, width, height }, widths, color, isFilled = false) => {
	const div = doc.createElement("div");

	div.className = "box";
	Object.assign(div.style, {
		left: `${left}px`,
		top: `${top}px`,
		width: `${Math.max(0, width)}px`,
		height: `${Math.max(0, height)}px`,
		borderWidth: widths.map((width) => `${width}px`).join(" "),
		borderColor: color,
		background: isFilled ? color : "none"
	});

	return div;
};

const shrink = ({ left, top, width, height }, [t, r, b, l]) => ({
	left: left + l,
	top: top + t,
	width: width - l - r,
	height: height - t - b
});

const grow = (rect, widths) => shrink(rect, widths.map((width) => -width));

const name = (doc, element, page) => {
	const span = doc.createElement("span");
	const classes = [...element.classList].slice(0, 3).map((name) => `.${name}`).join("");

	span.className = "name";
	span.textContent = page ? "@page" : element.localName;

	if (!page && (element.id || classes)) {
		const rest = doc.createElement("i");
		rest.textContent = (element.id ? `#${element.id}` : "") + classes;
		span.append(rest);
	}

	return span;
};

const text = (doc, className, content) => {
	const span = doc.createElement("span");
	span.className = className;
	span.textContent = content;
	return span;
};

/**
 * The name and size of the first element, with an arrow when it is out of view
 */
const label = (doc, { element, rect, scale }, count, page) => {
	const div = doc.createElement("div");
	const view = doc.defaultView;
	const mm = (pixels) => Math.round((pixels / scale / MM) * 10) / 10;
	const isAbove = rect.top + rect.height < 0;
	const isBelow = rect.top > view.innerHeight;
	const arrow = isAbove ? "↑ " : isBelow ? "↓ " : "";

	div.className = "label";
	div.append(
		...[
			arrow && text(doc, "size", arrow.trim()),
			name(doc, element, page),
			text(doc, "size", `${mm(rect.width)} × ${mm(rect.height)} mm`),
			count > 1 && text(doc, "count", `(${count})`)
		].filter(Boolean)
	);

	const height = 22;
	const bottom = view.innerHeight - height - 4;
	// above the element, below it, or inside when it fills the frame
	const top = isAbove
		? 4
		: isBelow
			? bottom
			: rect.top >= height + 4
				? rect.top - height - 2
				: rect.top + rect.height + 2 <= bottom
					? rect.top + rect.height + 2
					: Math.max(rect.top, 0) + 4;

	Object.assign(div.style, {
		left: `${Math.min(Math.max(4, rect.left), Math.max(4, view.innerWidth - 240))}px`,
		top: `${top}px`
	});

	return div;
};

const draw = () => {
	const { doc, target } = current;
	const view = doc.defaultView;
	const all = select(doc, target);
	// the sheet of `custom-layouts` is scaled to the width of the frame
	const transform = view.getComputedStyle(doc.body).transform;
	const scale = transform && transform !== "none" ? new view.DOMMatrix(transform).a || 1 : 1;
	const style = doc.createElement("style");
	const nodes = [style];
	let first = null;

	style.textContent = STYLE;

	for (const element of all.slice(0, LIMIT)) {
		const rect = element.getBoundingClientRect();

		if (rect.width === 0 && rect.height === 0) {
			continue;
		}

		const css = view.getComputedStyle(element);
		const sides = (prefix, suffix = "") =>
			["Top", "Right", "Bottom", "Left"].map(
				(side) => Math.max(0, parseFloat(css[`${prefix}${side}${suffix}`]) || 0) * scale
			);
		const margin = target.page ? [0, 0, 0, 0] : sides("margin");
		const border = sides("border", "Width");
		const padding = sides("padding");
		const inner = shrink(rect, border);

		nodes.push(
			box(doc, grow(rect, margin), margin, COLORS.margin),
			box(doc, rect, border, COLORS.border),
			box(doc, inner, padding, COLORS.padding),
			box(doc, shrink(inner, padding), [0, 0, 0, 0], COLORS.content, true)
		);

		first ??= { element, rect, scale };
	}

	if (first !== null) {
		nodes.push(label(doc, first, all.length, target.page));
	}

	layer(doc).replaceChildren(...nodes);
};

/**
 * Removes the boxes
 */
export const hide = () => {
	if (current === null) {
		return;
	}

	const { doc } = current;

	doc.removeEventListener("scroll", draw, { capture: true });
	doc.defaultView?.removeEventListener("resize", draw);
	doc.querySelector("code-inspector")?.remove();
	current = null;
};

/**
 * Shows the elements of a selector, or the sheet with `page`, in the
 * preview. Without a preview, nothing happens.
 */
export const show = (target) => {
	const doc = frame();
	const key = target.page ? "@page" : target.selector;

	if (doc?.body == null) {
		return hide();
	}

	if (current?.doc === doc && current.key === key) {
		return;
	}

	if (current?.doc !== doc) {
		hide();
		doc.addEventListener("scroll", draw, { capture: true, passive: true });
		doc.defaultView.addEventListener("resize", draw);
	}

	current = { doc, key, target };
	draw();
};
