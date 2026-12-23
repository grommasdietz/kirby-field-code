/**
 * Boxes over elements in the preview of Kirby, with the colors of the
 * developer tools of browsers: margin, border, padding and content. They
 * are in a layer of their own inside the frame, so a drawer covers them.
 *
 * Each area is filled in strips between its edges. A browser rounds the
 * width of a border to whole pixels, so frames of borders left thin gaps
 * between the areas. The edges are rounded to pixels of the screen once,
 * and two areas next to each other share the same one.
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
	.box { position: absolute; }
	.group { position: absolute; inset: 0; }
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

/**
 * The elements of a selector that can be seen. For `@page`, the sheets of
 * the pages of a PDF, see `kirby-pdf`, or the one long sheet.
 */
const select = (doc, { page, selector }) => {
	if (page) {
		const sheets = [...doc.querySelectorAll("[data-sheet]")];

		return sheets.length > 0 ? sheets : [doc.body];
	}

	try {
		return [...doc.querySelectorAll(selector)].filter(
			(element) =>
				element.closest("code-inspector") === null &&
				element.checkVisibility?.({ visibilityProperty: true }) !== false
		);
	} catch {
		// a selector that is being written
		return [];
	}
};

/**
 * How much the transforms around an element scale it, such as the sheet
 * of `kirby-layouts` or the pages of `kirby-pdf`
 */
const scaleOf = (view, element, cache) => {
	if (element?.nodeType !== 1) {
		return 1;
	}

	if (cache.has(element) === false) {
		const transform = view.getComputedStyle(element).transform;
		const own = transform && transform !== "none" ? new view.DOMMatrix(transform).a || 1 : 1;

		cache.set(element, own * scaleOf(view, element.parentElement, cache));
	}

	return cache.get(element);
};

/**
 * The part of the frame where an element can be seen, inside the elements
 * around it that clip, such as the windows of the pages of a PDF
 */
const clipOf = (view, element) => {
	const clip = { top: -Infinity, right: Infinity, bottom: Infinity, left: -Infinity };

	for (let node = element.parentElement; node && node !== view.document.documentElement; node = node.parentElement) {
		const css = view.getComputedStyle(node);
		const rect = node.getBoundingClientRect();

		if (css.overflowX !== "visible") {
			clip.left = Math.max(clip.left, rect.left);
			clip.right = Math.min(clip.right, rect.right);
		}

		if (css.overflowY !== "visible") {
			clip.top = Math.max(clip.top, rect.top);
			clip.bottom = Math.min(clip.bottom, rect.bottom);
		}
	}

	return clip;
};

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * The edges of a rectangle moved inwards by the widths: top, right,
 * bottom, left. Negative widths move them outwards.
 */
const inset = ({ top, right, bottom, left }, [t, r, b, l]) => ({
	top: top + t,
	right: Math.max(left + l, right - r),
	bottom: Math.max(top + t, bottom - b),
	left: left + l
});

const snap = (edges, ratio) =>
	Object.fromEntries(
		Object.entries(edges).map(([side, value]) => [side, Math.round(value * ratio) / ratio])
	);

const fill = (doc, { top, right, bottom, left }, color) => {
	const div = doc.createElement("div");

	div.className = "box";
	Object.assign(div.style, {
		left: `${left}px`,
		top: `${top}px`,
		width: `${right - left}px`,
		height: `${bottom - top}px`,
		background: color
	});

	return div;
};

/**
 * The boxes of an element, cut where something around it clips
 */
const clipped = (doc, view, clip, nodes) => {
	const div = doc.createElement("div");
	const sides = [
		clip.top,
		view.innerWidth - clip.right,
		view.innerHeight - clip.bottom,
		clip.left
	].map((side) => `${Number.isFinite(side) ? Math.max(side, 0) : 0}px`);

	div.className = "group";
	div.style.clipPath = `inset(${sides.join(" ")})`;
	div.append(...nodes);

	return div;
};

/**
 * The area between two rectangles, one inside the other
 */
const ring = (doc, outer, inner, color) =>
	[
		{ ...outer, bottom: inner.top },
		{ ...outer, top: inner.bottom },
		{ top: inner.top, right: inner.left, bottom: inner.bottom, left: outer.left },
		{ top: inner.top, right: outer.right, bottom: inner.bottom, left: inner.right }
	]
		.filter(({ top, right, bottom, left }) => right > left && bottom > top)
		.map((edges) => fill(doc, edges, color));

const name = (doc, element, page, title) => {
	const span = doc.createElement("span");
	const classes = [...element.classList].slice(0, 3).map((name) => `.${name}`).join("");

	span.className = "name";
	span.textContent = title ?? (page ? "@page" : element.localName);

	if (!title && !page && (element.id || classes)) {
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
 * The name and size of the first element, with an arrow when it is out of
 * view. `title` replaces the name.
 */
const label = (doc, { element, rect, scale }, count, { page, title, unit = "mm" }) => {
	const div = doc.createElement("div");
	const view = doc.defaultView;
	const size = (pixels) =>
		unit === "px" ? Math.round(pixels / scale) : Math.round((pixels / scale / MM) * 10) / 10;
	const isAbove = rect.top + rect.height < 0;
	const isBelow = rect.top > view.innerHeight;
	const arrow = isAbove ? "↑ " : isBelow ? "↓ " : "";

	div.className = "label";
	div.append(
		...[
			arrow && text(doc, "size", arrow.trim()),
			name(doc, element, page, title),
			text(doc, "size", `${size(rect.width)} × ${size(rect.height)} ${unit}`),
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
	const ratio = view.devicePixelRatio || 1;
	const style = doc.createElement("style");
	const nodes = [style];
	const scales = new Map();
	const shown = [];

	style.textContent = STYLE;

	// those inside the frame, also where something around them clips
	for (const element of select(doc, target)) {
		const rect = element.getBoundingClientRect();
		const clip = clipOf(view, element);

		if ((rect.width > 0 || rect.height > 0) && overlaps(rect, clip)) {
			shown.push({ element, rect, clip, scale: scaleOf(view, element, scales) });
		}

		if (shown.length === LIMIT) {
			break;
		}
	}

	for (const { element, rect, clip, scale } of shown) {
		const group = [];
		const css = view.getComputedStyle(element);
		const sides = (prefix, suffix = "") =>
			["Top", "Right", "Bottom", "Left"].map(
				(side) => Math.max(0, parseFloat(css[`${prefix}${side}${suffix}`]) || 0) * scale
			);
		const margin = target.page ? [0, 0, 0, 0] : sides("margin");
		const edges = { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left };
		const box = snap(edges, ratio);
		const outer = snap(inset(edges, margin.map((width) => -width)), ratio);
		const inner = snap(inset(edges, sides("border", "Width")), ratio);
		const content = snap(inset(inset(edges, sides("border", "Width")), sides("padding")), ratio);

		group.push(
			...ring(doc, outer, box, COLORS.margin),
			...ring(doc, box, inner, COLORS.border),
			...ring(doc, inner, content, COLORS.padding)
		);

		if (content.right > content.left && content.bottom > content.top) {
			group.push(fill(doc, content, COLORS.content));
		}

		nodes.push(clipped(doc, view, clip, group));
	}

	// named at the first one in view, as an element can be on several pages
	const named = shown.find(({ rect }) => rect.bottom > 0 && rect.top < view.innerHeight) ?? shown[0];

	if (named) {
		nodes.push(label(doc, named, shown.length, target));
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
 * preview. `title` is the name in their label, instead of the one of the
 * first element, and `unit: "px"` gives their size in pixels instead of
 * millimeters. Without a preview, nothing happens.
 */
export const show = (target) => {
	const doc = frame();
	const key = target.page ? "@page" : `${target.selector} ${target.title ?? ""}`;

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
