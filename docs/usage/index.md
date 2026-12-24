# Usage

A field for code in the Panel, with suggestions, colors and placeholders. Code with placeholders is a [template](#template) that PHP fills with values.

---

## Field

```yaml
fields:
  html:
    type: code
    language: html
    classes: css
  css:
    type: code
    language: css
    classes: html
```

| Property       | Value                                                                                                                      | Default |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- | ------- |
| `language`     | `html`, `css`, `js`, `json`, `php` or `yaml`. The code is only stored, never executed                                      | `html`  |
| `theme`        | `auto`, `light`, `dark` or a [theme](#themes)                                                                              | config  |
| `check`        | `email` marks HTML and CSS that mail apps do not support, see [Mail apps](#mail-apps)                                      | none    |
| `placeholders` | [Placeholders](#placeholders), as a list or a query that returns one                                                       | none    |
| `snippets`     | [Snippets](#snippets), as a list or a query that returns one                                                               | none    |
| `editSnippets` | Whether the field changes the snippets as well, each one below the line that prints it, see [Snippets](#snippets)          | `false` |
| `inherit`      | Query for the code that applies as long as the field is empty, see [Inherited code](#inherited-code)                       | none    |
| `inspect`      | Shows the elements under the pointer in the preview: `true`, or a query for the name of a snippet, see [Preview](#preview) | none    |
| `classes`      | Name of a field in the same form whose class names are suggested: one with CSS for HTML, or the other way round            | none    |
| `library`      | Query for more code whose class names are suggested, such as the CSS of another page                                       | none    |
| `files`        | Names of files to suggest in `src="…"` and `url(…)`, as a list or a query that returns one                                 | none    |
| `lineNumbers`  | Whether the lines have numbers                                                                                             | `true`  |
| `size`         | Height of an empty field: `small`, `medium`, `large` or `huge`                                                             | none    |

All other properties are those of a text field, such as `required` or `help`. The field grows with its code up to the height of the window, then the code scrolls inside it. The sizes are the heights of Kirby's textarea. In a low window, the field stays below the height of the window, so the end of the code can still be reached. In the form next to Kirby's preview, the field fits below the header of the form, so only the code scrolls, not the form.

### Editing

The editor is [CodeMirror](https://codemirror.net):

- Suggestions for tags, attributes, CSS properties, class names, files, placeholders and snippets
- Closing tags, brackets and quotes are added
- A new name in an opening or closing tag changes the other one as well

| Keys                 | Effect                                           |
| -------------------- | ------------------------------------------------ |
| `Cmd`/`Ctrl` `D`     | Selects the next place with the same text        |
| `Cmd`/`Ctrl` click   | Adds a cursor                                    |
| `Alt` drag           | Selects a column                                 |
| `Cmd`/`Ctrl` `/`     | Turns the line into a comment                    |
| `Alt` `Up` or `Down` | Moves the line                                   |
| `Cmd`/`Ctrl` `F`     | Searches and replaces                            |
| `Ctrl` `Space`       | Opens the suggestions                            |
| `F8`                 | Goes to the next mark of the [check](#mail-apps) |
| `Esc`, then `Tab`    | Leaves the field, as `Tab` indents the line      |

### Preview

With `inspect`, the pointer over the code shows its elements in Kirby's preview next to the form, as the developer tools of a browser do: margin, border, padding and content in their colors, with the name and size in millimeters, or in pixels with `check: email`. The areas are filled up to the pixels of the screen, so there is no gap between them. In HTML, this works for a tag, a placeholder, a section or a snippet. In CSS, it shows the elements of the selector under the pointer, or of the whole rule, and the sheets with their margins for `@page`. Where the preview splits the document into sheets of paper, an element appears on each page that shows it, such as a repeated table head, and only the part that its page shows.

```yaml
html:
  type: code
  inspect: true
header:
  type: code
  # the code of the snippet `header`
  inspect: page.slug
```

CSS needs nothing else. For HTML, the preview has to give each element its place in the code with [`Template::mark()`](#template). Without a preview, nothing happens.

Other plugins draw the same boxes with `window.panel.plugins.thirdParty.codeInspect`: `show({ selector, title })` for the elements of a selector, with `title` as their name in the label, and `hide()`. This suits elements that do not come from the code, such as placeholders in a text.

### Mail apps

With `check: email`, the field marks what mail apps do not support while the code is written:

```yaml
css:
  type: code
  language: css
  check: email
```

- A wavy line for what is missing in at least one of them, such as `display: flex` in Outlook on Windows
- A dotted line for what only works in part, such as `padding`, which Outlook on Windows only knows for table cells

The pointer over it shows the mail apps and a link to the details. The marks are hints and never keep the code from being saved, as many of these styles can simply be missing, such as round corners.

The data comes from [Can I email](https://www.caniemail.com) and counts Outlook, Gmail, Apple Mail, GMX, WEB.DE, T-Online, Yahoo, Samsung Email, Thunderbird and Proton Mail. It is part of the plugin, so the Panel asks no other site. It expects the CSS in the `style` attributes, where a tool such as [Emogrifier](https://github.com/MyIntervals/emogrifier) writes it before a mail is sent. So selectors have no marks, except those that only work in a `<style>` element, such as `:hover`.

### Inherited code

With `inherit`, an empty field shows the code that applies instead. It is locked until “Change” takes it over. “Reset” is there whenever the field has code of its own, also code that equals the other one, and empties the field again, so that it follows the other code.

```yaml
html:
  type: code
  inherit: page.parent.html
```

---

## Themes

`auto` follows the light or dark mode of the Panel, `light` and `dark` keep one. Two themes are included, `kirby` and `github`. `github-dark` keeps the dark mode of a theme.

Add your own in the config, then use its name in a blueprint or for all fields:

```php
'grommasdietz.field-code.theme'  => 'studio',
'grommasdietz.field-code.themes' => [
    'studio' => [
        'background' => ['#fff', '#111'],
        'tag'        => ['#c00', '#f88'],
        'string'     => 'green',
    ],
],
```

Each color is one value, or a pair for light and dark. Missing ones come from `kirby`. With `'mode' => 'dark'`, a theme is always dark. [options/themes.php](../../options/themes.php) has all names.

---

## Placeholders

```yaml
html:
  type: code
  placeholders:
    title:
      label: Title
      required: true
    sender:
      label: Sender
      fields:
        name: Name
    rows:
      label: Rows
      list: true
      required: true
      fields:
        name: Name
        price: Price
```

Each one that the code does not have yet has a button above it, and a click inserts it where the cursor was last, also in an open snippet. A placeholder, list or snippet loses its button once it is in the code, also in a snippet that the code prints. A placeholder with fields, such as `sender`, keeps its button until the code has each field, and its menu only has those still missing. Required ones are orange, so these are the ones the code misses. Suggestions still offer all of them, for a value that is printed twice. Code that is locked has no buttons.

The buttons come in groups: the required ones in orange, the optional ones and the snippets. In the snippet of a list, the fields of each entry, see [Snippets](#snippets).

| Property   | Value                                                                               |
| ---------- | ----------------------------------------------------------------------------------- |
| `label`    | Text or key of a translation. A placeholder with nothing else can be just its label |
| `required` | The code needs it. Without it, the field is invalid                                 |
| `multiple` | Whether it can be there more than once. By default, required ones and lists cannot  |
| `list`     | Whether it repeats, with `fields` for each entry                                    |
| `fields`   | Placeholders inside, for `{{ sender.name }}` or a section                           |
| `hidden`   | Whether it has no button, only a suggestion                                         |
| `type`     | `date` for a value that takes the [formats](#formats) of a date                     |

Placeholders that do not exist, unknown formats and sections without an end are errors as well. As for any other field, Kirby saves a draft with errors, but does not publish it.

### Snippets

Markup with a name, which the code uses as `{{> header }}`:

```yaml
html:
  type: code
  snippets:
    header: "<header>{{ title }}</header>"
    rows:
      label: Rows
      code: "<li>{{ name }}</li>"
```

- Each one has a button like a placeholder. Its menu inserts the name or the markup itself
- One with the name of a list is the markup of each entry. `<ul>{{ rows }}</ul>` prints it once for each row, with the fields of the row first, as `{{# rows }}…{{/ rows }}` does. The element around the entries stays in the code. The same goes for a placeholder with fields, such as `{{ sender }}`, which prints its snippet once with its fields
- Placeholders inside a snippet count for the code that uses it

With `editSnippets`, an arrow before each tag that prints a snippet opens it below the line, with its own line numbers from 1, as it is a file of its own. The snippet of a list has buttons for the fields of each entry that it does not have yet. The other placeholders are suggested, the buttons above the code have them. Its header is a single line: whether it is inherited or changed, with “Change” to take its code over or “Reset” to follow the given one again. Its name is in the tag above it. The value of the field is then `{"code": "…", "snippets": {"rows": "…"}}`, with only the snippets that were changed. A snippet inside itself cannot be opened there again.

---

## Template

```php
use GrommasDietz\Code\Markup;
use GrommasDietz\Code\Template;

echo (new Template($page->html()->value()))->render([
    'title' => 'Hello',
    'intro' => new Markup('<p>Already HTML</p>'),
    'rows'  => [['name' => 'One'], ['name' => 'Two']],
], [
    'rows' => '<li>{{ name }}</li>',
]);
```

The tags are those of [Mustache](https://mustache.github.io/mustache.5.html), with [formats](#formats) as in Twig. They are not Kirby's [query language](https://getkirby.com/docs/guide/blueprints/query-language): they only print the values that PHP passes.

| Code                      | Effect                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `{{ name }}`              | Prints a value, escaped and with its line breaks. A list prints its snippet for each entry      |
| `{{ sender.name }}`       | Prints a value inside another one                                                               |
| `{{# rows }}…{{/ rows }}` | Repeats for each entry of a list, or prints once if there is a value, e.g. for an optional part |
| `{{^ rows }}…{{/ rows }}` | Prints if there is no value                                                                     |
| `{{> header }}`           | Prints a snippet, with the values that apply at this place                                      |

The second argument has the snippets, which Mustache calls partials. There are no other expressions besides [formats](#formats), so the code cannot reach anything but its values. An unknown name stays visible in the output, as does a snippet inside itself. Unlike Mustache, a list printed as `{{ rows }}` repeats its snippet, and there are no comments, triple braces or other delimiters. Values that are already HTML pass as `Markup`.

For the [preview](#preview) of a field with `inspect`, `Template::mark($code, $name)` gives each element its place, e.g. `data-code="header:2"` for the third element of the snippet `header`. Mark the code and each snippet with its name, and only in the preview:

```php
$snippets = ['header' => Template::mark($header, 'header')];

echo (new Template(Template::mark($html)))->render($values, $snippets);
```

### Formats

A pipe formats a value, as in Twig, Liquid or Jinja:

| Code                           | Effect                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `{{ date }}`                   | A date in the language of the page, `01.12.2026` (`medium`)                                                                          |
| `{{ date \| short }}`          | `01.12.26`                                                                                                                           |
| `{{ date \| long }}`           | `1. Dezember 2026`                                                                                                                   |
| `{{ date \| full }}`           | `Dienstag, 1. Dezember 2026`                                                                                                         |
| `{{ date \| date("MMMM y") }}` | `Dezember 2026`, with a [pattern of ICU](https://unicode-org.github.io/icu/userguide/format_parse/datetime/#date-field-symbol-table) |
| `{{ name \| upper }}`          | `NAME`, and `lower` for `name`                                                                                                       |

A date is a `DateTimeInterface`, a timestamp or a text that starts with a day, such as `2026-12-01`. Formats follow each other, `{{ date | date("y") | upper }}`. One that is not a date or text leaves the value as it is. The config adds formats, each one a function that gets the value and the text in brackets. `Filters::toDate()` reads a date in each of these forms:

```php
// site/config/config.php
use GrommasDietz\Code\Filters;

'grommasdietz.field-code.filters' => [
    'quarter' => function (mixed $value, string|null $text) {
        $date = Filters::toDate($value);

        return $date !== null ? 'Q' . ceil($date->format('n') / 3) : $value;
    },
],
```

To show the code with the names instead of values, render it with `Placeholders::from($definitions)->asWritten()`: each placeholder prints as it is written, with its formats, and each list once.

---

Next: Continue with [Contributions](../contributions/index.md)
