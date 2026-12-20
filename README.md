# Kirby Field Code

A `code` field for the [Kirby CMS](https://getkirby.com) Panel, with suggestions, colors and placeholders, and the small template language that fills these placeholders.

## Requirements

- Kirby 6.0.1 or later in the Kirby 6 series
- PHP 8.3+

## Installation

```bash
composer require grommasdietz/kirby-field-code
```

> [!TIP]
> For a manual install, download the **Source code (zip)** archive of a GitHub release and copy it to `site/plugins/kirby-field-code`.

## Quickstart

Add the field to a blueprint:

```yaml
fields:
  html:
    type: code
    language: html
```

The editor suggests tags, attributes, CSS properties and class names. [Placeholders](docs/usage/index.md#placeholders) and [snippets](docs/usage/index.md#snippets) turn the code into a template that the [template language](docs/usage/index.md#template) fills.

### Documentation

- [Usage](docs/usage/index.md): The field, themes, placeholders, snippets and the template language

All guides, including [contributions](docs/contributions/index.md) and [maintenance](docs/maintenance/index.md), are listed in the [documentation](docs/index.md).

---

## Project information

- [Changelog](CHANGELOG.md)
- [Security policy and reporting](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

---

## License

[MIT](LICENSE.md) © 2026 Grommas Dietz
