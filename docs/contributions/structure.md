# Plugin structure

Runtime entry points:

- `index.php`: registers the plugin and provides a small PSR-4 fallback for dependency-free manual installations.
- `index.js` / `index.css`: compiled Panel assets that must be committed for releases.
- `assets/index.js`: the compiled editor with CodeMirror, committed as well. The Panel loads `index.js` in every view, so the editor is a file of its own that `CodeInput.vue` only loads for a code field.

Authoring sources:

- `src/index.js`, `src/panel/**`: Panel code built with `kirbyup`.
- `src/editor.js`: the entry of `assets/index.js`. Import CodeMirror only in modules that this file loads, otherwise it ends up in both builds.
- `lib/` (PHP): add classes under the `GrommasDietz\\Code\\` namespace.

Optional plugin folders. Add them only when they contain shipped files. Skip empty placeholders:

- `assets/`: Panel-facing static assets (fonts, extra JS/CSS) that are not bundled via `kirbyup`.
- `blueprints/`: Panel blueprints for fields and blocks.
- `snippets/` / `templates/`: frontend rendering helpers.
- `models/` / `methods/`: PHP models and global helpers.
- `translations/`: localized strings for the Panel and site.
- `config/` / `routes/`: plugin defaults and route definitions.
- `resources/`: shared files (e.g. images) that should ship with the plugin.

Playground:

- `playground/`: self-contained Kirby site for integration/browser tests.
- `playground/site/blueprints/pages/about.yml`: code fields to try the plugin, also for the browser tests.

When you add blocks, marks, fields, routes, config folders, or other Kirby pieces:

- Run `pnpm build` when Panel source changes, then verify the generated assets.
- Add focused fixtures to `playground/site/**` if tests need them.
- Update `psalm.xml.dist` when you add new plugin folders (see below).
- Extend PHPUnit/Playwright coverage for new behavior.

---

## Psalm configuration

Psalm errors if directories referenced in `issueHandlers` don't exist. The repository ships with global suppressions for common Kirby patterns, plus directory-specific rules only for folders that always exist (`config`, `templates`).

When you add plugin folders, update `psalm.xml.dist`:

| Folder added          | Psalm update                                                       |
| --------------------- | ------------------------------------------------------------------ |
| `snippets/`           | Add `<directory name="snippets" />` under `<UndefinedMagicMethod>` |
| `models/`             | Add to `<projectFiles>` if outside `lib/`                          |
| `blueprints/`         | No change needed (YAML only)                                       |
| `assets/`             | No change needed (static files)                                    |
| `translations/`       | No change needed (PHP arrays, covered globally)                    |
| `config/` / `routes/` | Add `<directory name="..." />` under `<InvalidScope>`              |

Example: adding a `snippets/` folder:

```xml
<UndefinedMagicMethod>
    <errorLevel type="suppress">
        <directory name="playground/site/templates" />
        <directory name="snippets" />
    </errorLevel>
</UndefinedMagicMethod>
```

Only add directories that actually exist to avoid Psalm errors.

---

## Integrations and secrets

The baseline tests need no environment file. Use fake defaults and environment-variable overrides. Add a sanitized `.env.example` and a dependency such as `vlucas/phpdotenv` only when the specific integration requires local configuration.

---

Next: Continue with [Workflow](./workflow.md)
