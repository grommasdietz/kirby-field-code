#!/usr/bin/env node
/**
 * Writes `src/panel/email-support.json` with what mail apps do not support,
 * from the open data of https://www.caniemail.com (MIT, Rémi Parmentier).
 *
 * node tools/update-email-support.mjs [data.json]
 */
import fs from "node:fs";

const SOURCE = "https://www.caniemail.com/api/data.json";
const TARGET = "src/panel/email-support.json";

// the mail apps that count, in the order of the messages
const CLIENTS = {
  outlook: "Outlook",
  gmail: "Gmail",
  "apple-mail": "Apple Mail",
  gmx: "GMX",
  "web-de": "WEB.DE",
  "t-online-de": "T-Online",
  yahoo: "Yahoo",
  "samsung-email": "Samsung Email",
  thunderbird: "Thunderbird",
  protonmail: "Proton Mail",
};

const PLATFORMS = {
  android: "Android",
  "desktop-app": "Desktop",
  "desktop-webmail": "Web",
  ios: "iOS",
  macos: "Mac",
  "outlook-com": "Web",
  windows: "Windows",
};

// no longer maintained by their makers, or hardly used
const LEFT_OUT = ["outlook/windows-mail", "gmail/mobile-webmail"];

const IGNORED = [
  // selectors that an inliner resolves, as the styles belong into `style`
  /^css-(selector-|pseudo-class-(first|lang|last|link|not|nth|only))/,
  // nothing that a reader would miss
  /^css-(comments|cursor|important|sytem-ui|user-select)$/,
  /^html-(aria-.*|body|doctype|lang|meta-.*|role|style|target)$/,
  // kinds of an element that is already in the list, or not found in the code
  /^html-(anchor-links|button-reset|input-(checkbox|hidden|radio|reset|submit))$/,
  /^(amp|bimi|image-hdr)$/,
];

// What only works in part, by the note that says so. `email.js` knows which
// code each one is about.
const PARTIAL = {
  "letter-spacing": ["css-letter-spacing", /`em`/],
  "margin-auto": ["css-margin", /`auto`/],
  "margin-negative": ["css-margin", /Negative values/],
  "max-width": ["css-max-width", /Only works on `<table>`/],
  padding: ["css-padding", /table cells/],
  "rgb-spaces": ["css-rgb", /whitespace syntax/i],
  "text-align": ["css-text-align", /`start` and `end`/],
  "text-transform": ["css-text-transform", /`lowercase`/],
  width: ["css-width", /Not supported on `<body>`/],
};

const [file] = process.argv.slice(2);
const { data, last_update_date: updated } = file
  ? JSON.parse(fs.readFileSync(file, "utf8"))
  : await (await fetch(SOURCE)).json();

/**
 * Names of the mail apps whose latest result passes the test, such as
 * `Outlook (Windows)`. One that fails wherever it was tested has no platforms.
 */
function clientsOf(feature, test) {
  return Object.entries(CLIENTS).flatMap(([family, name]) => {
    const all = Object.entries(feature.stats[family] ?? {}).filter(
      ([platform, results]) =>
        !LEFT_OUT.includes(`${family}/${platform}`) &&
        Object.keys(results).length > 0,
    );
    const matching = all.filter(([, results]) =>
      test(Object.values(results).at(-1)),
    );

    if (matching.length === 0) {
      return [];
    }

    const platforms = [
      ...new Set(
        matching.map(([platform]) => {
          if (!PLATFORMS[platform]) {
            throw new Error(`Unknown platform "${platform}" of ${name}`);
          }

          return PLATFORMS[platform];
        }),
      ),
    ];

    return matching.length === all.length
      ? [name]
      : [`${name} (${platforms.join(", ")})`];
  });
}

const missing = {};
const partial = {};

for (const feature of data) {
  const clients = IGNORED.some((pattern) => pattern.test(feature.slug))
    ? []
    : clientsOf(feature, (result) => result.startsWith("n"));

  if (clients.length > 0) {
    missing[feature.slug] = clients.join(", ");
  }
}

for (const [name, [slug, note]] of Object.entries(PARTIAL)) {
  const feature = data.find((item) => item.slug === slug);
  const numbers = Object.entries(feature?.notes_by_num ?? {})
    .filter(([, text]) => note.test(text))
    .map(([number]) => `#${number}`);
  const clients = feature
    ? clientsOf(feature, (result) =>
        numbers.some((number) => result.split(" ").includes(number)),
      )
    : [];

  if (clients.length === 0) {
    throw new Error(`The note of "${slug}" is gone, check "${name}"`);
  }

  partial[name] = { clients: clients.join(", "), slug };
}

fs.writeFileSync(
  TARGET,
  `${JSON.stringify({ updated: updated.slice(0, 10), missing, partial }, null, "\t")}\n`,
);
console.log(
  `${Object.keys(missing).length} features of ${updated.slice(0, 10)} in ${TARGET}`,
);
