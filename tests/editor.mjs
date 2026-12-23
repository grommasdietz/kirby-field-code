// The editor without a browser: placeholders, suggestions and renamed tags
import assert from "node:assert/strict";
import { CompletionContext } from "@codemirror/autocomplete";
import { css as cssLanguage } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import classes from "../src/panel/classes.js";
import { problems } from "../src/panel/email.js";
import { elements } from "../src/panel/elements.js";
import files from "../src/panel/files.js";
import { cssTarget, htmlTarget } from "../src/panel/inspect.js";
import placeholders from "../src/panel/placeholders.js";
import rename from "../src/panel/rename.js";
import { places, printed } from "../src/panel/parts.js";
import { read, used } from "../src/panel/tags.js";

const item = (name, options = {}) => ({
	name,
	label: name,
	required: false,
	multiple: true,
	list: false,
	markup: null,
	fields: [],
	...options
});
const all = [
	item("title"),
	item("from", { fields: [item("name")] }),
	item("rows", { list: true, fields: [item("cell"), item("title")] })
];

// the same rules as in tests/code.php
const tags = (code) => read(code, all).tags;
const counted = (code) =>
	tags(code)
		.filter((tag) => tag.counts)
		.map((tag) => tag.root);
const unknown = (code) =>
	tags(code)
		.filter((tag) => !tag.isKnown)
		.map((tag) => tag.name);

assert.deepEqual(counted("{{ title }}{{# rows }}{{ title }}{{ rows }}{{/ rows }}"), ["title", "rows"]);
assert.deepEqual(counted("{{ from.name }}{{^ title }}{{/ title }}"), ["from"]);
assert.deepEqual(unknown("{{ cell }}{{ from.age }}{{# rows }}{{ cell }}{{/ rows }}"), ["cell", "from.age"]);
assert.deepEqual(unknown("{{# rows }}{{/ title }}"), ["rows", "title"]);
assert.deepEqual(tags('{{ title | long }}{{ from.name|date("d. MMMM y") | upper }}').map(({ name, filters, isKnown }) => [name, filters, isKnown]), [["title", ["long"], true], ["from.name", ["date", "upper"], true]]);

// a snippet counts where the code has it
const snippets = [{ name: "head", label: "Head", code: "<h1>{{ title }}</h1>{{ cell }}" }];
const nested = read("a{{> head }}{{> foot }}", all, snippets).tags;

assert.deepEqual(nested.map(({ name, from, isKnown }) => [name, from, isKnown]), [["head", 1, true], ["title", 1, true], ["cell", 1, false], ["foot", 12, false]]);
assert.equal(read("{{# rows }}{{> head }}{{/ rows }}", all, snippets).tags[3].isKnown, true);
assert.equal(read("{{> loop }}", all, [{ name: "loop", code: "{{> loop }}" }]).tags.length, 2);

// a list prints its snippet for each entry, with its fields first, where the list counts once
const list = read("{{ rows }}", all, [{ name: "rows", label: "Rows", code: "<li>{{ cell }}{{ title }}</li>{{ from.name }}{{# rows }}{{/ rows }}" }]).tags;

assert.deepEqual(list.filter((tag) => tag.counts).map(({ root, isNested, snippet }) => [root, Boolean(isNested), snippet]), [["rows", false, undefined], ["from", true, "rows"]]);
assert.ok(list.every((tag) => tag.isKnown), "The fields of a list must be known in its snippet");

// what the buttons above the code leave out: each value, field and snippet the code has
const has = (code, withSnippets = []) => [...used(code, all, withSnippets)];

assert.deepEqual(has("{{ title }}{{ title }}{{ from.name }}{{^ rows }}{{/ rows }}"), ["title", "from.name"]);
assert.deepEqual(has("{{# from }}{{ name }}{{/ from }}{{# rows }}{{ cell }}{{/ rows }}"), ["from.name", "rows", "rows.cell"]);
assert.deepEqual(has("{{ from }}"), [], "A placeholder with fields and no snippet prints none of them");
assert.deepEqual(has("{{ from }}{{> head }}{{> foot }}", [{ name: "from", code: "{{ name }}" }, ...snippets]), ["from", "from.name", ">head", "title"]);

// the elements in the order of the code, as `Template::mark()` in tests/code.php has them
const markup = '<!-- <i> --><p class="a>b">x<br/></p><style>a<b</style><TD>{{# l }}<b>{{/ l }}</td></p>';

assert.deepEqual(elements(markup).map((from) => markup.slice(from, from + 3)), ["<p ", "<br", "<st", "<TD", "<b>"]);

// the last `|` marks the cursor
const open = (text, extensions) => {
	const position = text.lastIndexOf("|");

	return EditorState.create({
		doc: text.slice(0, position) + text.slice(position + 1),
		selection: { anchor: position },
		extensions
	});
};
const suggest = async (text, extension, at) => {
	const state = open(text, [extension]);
	const { head } = state.selection.main;
	const labels = [];

	for (const source of state.languageDataAt("autocomplete", head)) {
		const result = await source(new CompletionContext(state, head, false));
		labels.push(...(result?.options ?? []).map(({ label }) => label));
	}

	assert.equal(
		state.languageDataAt("autocomplete", head)[0],
		state.languageDataAt("autocomplete", head)[0],
		"A source must stay the same, otherwise the editor ignores it"
	);

	return at === undefined ? labels : labels[at];
};
const names = placeholders(() => all, () => [{ name: "foot", label: "", code: "" }]);

assert.deepEqual(await suggest("{{ ti|", names), ["title", "from.name", "#rows", ">foot"]);
assert.equal(await suggest("{{# rows }}{{|", names, 0), "/rows");
assert.ok((await suggest("{{# rows }}{{ |", names)).includes("cell"));
assert.deepEqual(await suggest("{{# |", names), ["#title", "#from", "#rows"]);
assert.deepEqual(await suggest("<p>|", names), []);

assert.deepEqual(await suggest("{{> |", names), [">foot"]);

// formats after a pipe, as `Filters` has them
const formats = placeholders(() => all, () => [], () => ["long", "date", "upper"]);

assert.deepEqual(await suggest("{{ title | |", formats), ["long", "date", "upper"]);
assert.deepEqual(await suggest('{{ title | date("y") | u|', formats), ["long", "date", "upper"]);
assert.deepEqual(await suggest("{{ title |", formats), []);
assert.deepEqual(await suggest("title | |", formats), []);
assert.deepEqual(await suggest('<img src="lo|', files(() => ["logo.svg"])), ["logo.svg"]);
assert.deepEqual(await suggest("a { background: url(|", files(() => ["logo.svg"])), ["logo.svg"]);
assert.deepEqual(await suggest("a { background: |", files(() => ["logo.svg"])), []);

const css = ".a { color: red } /* .no */ .b:hover .c-d { margin: .5em; background: url(x.png) }";
assert.deepEqual(await suggest('<p class="x |', classes("html", () => css)), ["a", "b", "c-d"]);
assert.deepEqual(await suggest("<p>|", classes("html", () => css)), []);
assert.deepEqual(await suggest(".|", classes("css", () => '<p class="b a {{ x }}">')), ["a", "b"]);
assert.deepEqual(await suggest("p { margin: .|", classes("css", () => '<p class="a">')), []);

// both names of a pair change, unless a new tag is typed
const type = (text, insert, { from = 0, to = 0, isPlaced = true } = {}) => {
	let state = open(text, [html(), rename]);
	const { head } = state.selection.main;

	if (isPlaced) {
		state = state.update({ selection: { anchor: head } }).state;
	}

	return state
		.update({
			changes: { from: head + from, to: head + to, insert },
			userEvent: "input.type"
		})
		.state.doc.toString();
};

assert.equal(type("<div|>a<b>c</b></div>", "x"), "<divx>a<b>c</b></divx>");
assert.equal(type("<div>a</div|>", "x"), "<divx>a</divx>");
assert.equal(type("<div|>a</div>", "", { from: -1 }), "<di>a</di>");
assert.equal(type("<div|>a</div>", " class"), "<div class>a</div>");
assert.equal(type("<div|>a</div>", "x", { isPlaced: false }), "<divx>a</div>");
assert.equal(type("<div|>a</p>", "x"), "<divx>a</p>");

// what shows in the preview under the pointer, `|` marks it
const target = (text, language, options) => {
	const state = open(text, [language === "css" ? cssLanguage() : language]);
	const pos = state.selection.main.head;

	return language === "css" ? cssTarget(state, pos) : htmlTarget(state, pos, options);
};
const page = (text) =>
	target(text, html(), {
		source: "",
		placeholders: all,
		snippets: [{ name: "rows", code: "<ol></ol>" }, { name: "foot", code: "<hr>" }]
	})?.selector ?? null;

assert.equal(page('<p cl|ass="a">{{ title }}</p>'), '[data-code=":0"]');
assert.equal(page("<p>{{ title }}</|p>"), '[data-code=":0"]');
assert.equal(page("<p>{{ ti|tle }}</p>"), '[data-code=":0"]');
assert.equal(page("<p>te|xt</p>"), null);
assert.equal(page("<p></p>{{ ro|ws }}{{> foot }}"), '[data-code^="rows:"]:not([data-code^="rows:"] *)');
assert.equal(page("{{> fo|ot }}"), '[data-code^="foot:"]:not([data-code^="foot:"] *)');
assert.equal(page("<ul>{{# ro|ws }}<li>{{ cell }}</li><li></li>{{/ rows }}</ul>"), '[data-code=":1"], [data-code=":2"]');
assert.equal(page('<tr class="{{# ti|tle }}x{{/ title }}"></tr>'), '[data-code=":0"]');
assert.equal(
	target("<td>|</td>", html(), { source: "rows", placeholders: [], snippets: [] })?.selector,
	'[data-code="rows:0"]'
);

const rule = (text) => target(text, "css");
const sheet = ".a, .b:hover::before { color: red; .c & { x: y } }";
const at = (text, mark) => sheet.replace(text, mark);

assert.deepEqual(rule(at(".a", ".|a")), { selector: ".a" });
assert.deepEqual(rule(at(".b:", ".|b:")), { selector: ".b" });
assert.deepEqual(rule(at("color", "co|lor")), { selector: ".a, .b" });
assert.deepEqual(rule(at(".c &", ".|c &")), { selector: ".c :is(.a, .b)" });
assert.deepEqual(rule(".a { .|b { } }"), { selector: ":is(.a) .b" });
assert.deepEqual(rule("@page { mar|gin: 1mm; @top-left { content: x } }"), { page: true });
assert.deepEqual(rule("@page { @top-left { con|tent: x } }"), { page: true });
assert.deepEqual(rule("@media print { td > ::mar|ker { } }"), { selector: "td > *" });
assert.equal(rule("@font-face { s|rc: url(a) }"), null);

// snippets inside the code: where it prints them, and which it prints at all
const parts = [
	{ name: "rows", label: "Rows", code: "<li>{{ cell }}</li>{{> head }}" },
	{ name: "from", label: "From", code: "<p>{{ name }}</p>" },
	{ name: "head", label: "Head", code: "<h1>{{ title }}</h1>{{> head }}" },
	{ name: "foot", label: "Foot", code: "<footer></footer>" }
];
assert.deepEqual(
	places("{{ title }}\n{{ rows }}{{ from }}{{> foot }}{{ from.name }}{{# rows }}{{/ rows }}{{> nope }}", all, parts).map(({ name, from }) => [name, from]),
	[["rows", 12], ["from", 22], ["foot", 32]],
	"Lists, groups with a snippet and snippets must be printed where their tag is"
);
assert.deepEqual([...printed("{{ rows }}", all, parts)], ["rows", "head"], "A snippet must print the snippets in it, once");
assert.deepEqual([...printed("{{ from.name }}", all, parts)], [], "A field of a group must not print its snippet");

// what mail apps do not support, by the data of Can I email
const email = (code, language) => {
	const state = EditorState.create({ doc: code, extensions: [language] });

	return problems(code, ensureSyntaxTree(state, code.length, 5000)).map(({ from, to, partial, slug }) => [code.slice(from, to), partial ?? slug]);
};

assert.deepEqual(
	email('.a, .b > p:first-child { margin: 0 0 16px; color: rgb(0, 0, 0); font: 16px/1.5 Arial, sans-serif; display: block; text-align: left; letter-spacing: 0.5px }', cssLanguage()),
	[],
	"What works everywhere must not be marked, nor selectors that an inliner resolves"
);
assert.deepEqual(
	email(".a { display: flex; width: calc(1rem + 2px); margin-top: -4px; padding: 0; border-top-left-radius: 2px; --x: 1; background: url(a.webp) } b:hover { }", cssLanguage()),
	[
		["display: flex", "css-display-flex"],
		["width: calc(1rem + 2px)", "width"],
		["calc", "css-unit-calc"],
		["1rem", "css-unit-rem"],
		["margin-top: -4px", "margin-negative"],
		["border-top-left-radius", "css-border-radius"],
		["--x", "css-variables"],
		["background: url(a.webp)", "css-background-image"],
		["url(a.webp)", "image-webp"],
		["hover", "css-pseudo-class-hover"]
	]
);
assert.deepEqual(
	email('@font-face { src: url("a.avif") } @media (prefers-color-scheme: dark) { p { gap: 0 } } @media (max-width: 9px) { } @supports (gap: 0) { }', cssLanguage()),
	[["@font-face", "css-at-font-face"], ["@media", "css-at-media-prefers-color-scheme"], ["gap", "css-gap"], ["@media", "css-at-media"], ["@supports", "css-at-supports"]],
	"The font in a rule and the condition of one are no styles"
);
assert.deepEqual(
	email('<table width="9"><tr><td style="padding: 9px; display: grid">{{ title }}</td></tr></table><section><img src="a.avif" srcset="b"><img src="{{ title }}.png"></section>', html()),
	[["padding: 9px", "padding"], ["display: grid", "css-display-grid"], ["section", "html-semantics"], ['"a.avif"', "image-avif"], ["srcset", "html-srcset"]],
	"The styles in attributes must count, and an element once"
);

console.log("Code editor: placeholders, suggestions, renamed tags, parts, the preview and the check for mail apps passed.");
