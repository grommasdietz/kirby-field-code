# Agent guide

Office plugin of Grommas Dietz, in a repository of its own since 2026-12-20. It keeps the shared workflow below and adds its own rules above it.

## Plugin rules

- Plugin entry: `index.php` registers `App::plugin('grommasdietz/code', ...)`. PHP classes live in `lib/` under `GrommasDietz\Code\`. Panel source in `src/` builds with kirbyup into `index.js` and `index.css`.
- Keep the handle `grommasdietz/code`, its options `grommasdietz.code.*` and the names of blueprints, fields and stored values stable. Sites already configure and store them.
- `tests/code.php` holds the checks of the plugin from its time in the office site. It boots Kirby with the root Composer dependencies, the checkout, the plugins in `site/plugins` and the test plugins in `tests/Fixtures/plugins`. Move checks into PHPUnit tests when you change them.
- **One distribution policy.** Dependency-free plugins may use GitHub tag archives. Plugins with unbundled runtime dependencies are Composer-only. Do not upload redundant source or vendor-inclusive ZIP assets.
- **Synchronized versions.** The Git tag, `composer.json` and the private tooling-only `package.json` contain the same version. Semantic Release updates them together. Releases stay off in `ci.yml` until the plugin is published. Use `pnpm run build:check` to detect stale Panel assets.
- Playground: `playground/` is a disposable Kirby site for the browser tests and for trying the plugin. Keep fixtures under `playground/site/**` minimal.
- Root PHP tests stay self-contained through root Composer dev dependencies. Use the playground install only for application and browser tests.
- Add new plugin folders and fixtures to `psalm.xml.dist` when they contain PHP that Psalm should inspect.
- Commitlint enforces the commit format. The editor does not prefill commit messages.
- Before sharing or releasing an archive, run `pnpm run docs:verify` and `pnpm run test:archive`. State any intentionally skipped suite in the PR description.

<!-- shared:kirby-plugin-workflow — identical in every Grommas Dietz Kirby plugin repository. Change it in kirby-plugin first, then copy it unchanged. -->

## Shared workflow

- Do not commit local state: credentials, environment files, accounts, sessions, caches, databases, test reports, local plugin links or installed dependencies.
- Committed Panel assets such as `index.js` and `index.css` are build output. Edit `src/`, rebuild with `pnpm run build` and commit the result.
- Use Conventional Commits and focused diffs. Keep source, tests, translations, documentation and generated assets aligned.
- Keep public classes, options, routes, commands, stored data and blueprint handles stable unless a change intentionally breaks them.
- Add regression coverage for fixes. Keep fixtures deterministic and fictional, and never contact real services in default tests.
- Panel copy uses sentences or commas. Avoid semicolons and centered dots as separators.
- Prefer Kirby's built-in Panel icons. When Kirby has none, add the Remix Icon glyph under its Remix name without the `-line` suffix, such as `calculator` for `calculator-line`, and drop it once Kirby ships an icon of that name.
- Install with `composer run setup` and `pnpm run setup`. Before handing over changes, run `composer run verify` and `pnpm run verify`. CI runs the same two commands through the shared `kirby-plugin` workflow in `grommasdietz/.github`, so add new checks to them, not to workflow files. Use the focused lint, Psalm, test and build commands while iterating.
- Keep the README a short user-facing quickstart. Follow [STYLE_GUIDE.md](STYLE_GUIDE.md) and the [documentation guidance](docs/contributions/documentation.md).
- This file is canonical. Assistants such as Copilot read it directly, so do not add per-assistant instruction files.

<!-- /shared:kirby-plugin-workflow -->
