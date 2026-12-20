# Tests

Run tests after PHP or Panel changes and add regression coverage for fixes.

> [!IMPORTANT]
> Complete the [setup](./setup.md) first.

---

## Complete verification

```bash
composer run verify
pnpm run verify
```

The Composer suite covers formatting, Psalm, unit tests, integration tests, and the fast plugin smoke test. The pnpm suite checks generated assets, JavaScript, the compiled bundle, docs, archive metadata and contents, and Playwright.

---

## PHP tests

Run all PHP tests:

```bash
composer test
```

Target individual suites while iterating:

```bash
composer test:unit
composer test:integration
composer test:smoke
composer test:checks
composer test -- --filter ExampleTest
```

`composer test:checks` runs `tests/code.php`, which checks the template language, formats, placeholders, snippets, themes and the field. `pnpm test:editor` checks the suggestions of the editor on a temporary site. It boots Kirby with the root dependencies, the checkout, the plugins in `site/plugins` and the test plugins in `tests/Fixtures/plugins`.

Root tests load only `vendor/autoload.php`. They do not fall back to `playground/vendor`. Use `tests/TestCase.php` and `tests/Support/TestEnvironment.php` to boot Kirby against deterministic playground roots.

Pass a map of plugin directories as the second argument of `bootKirby()` to load other plugins first, such as a fixture plugin in `playground/site/plugins/` or an optional sibling plugin. `TranslationContractTest` keeps every language in `translations/` in line with the English keys and placeholders. `RouteActionsTest` refuses static closures as route actions, because Kirby binds every route action to an object.

Coverage requires Xdebug or PCOV:

```bash
composer test:coverage
```

---

## PHP quality

```bash
composer lint
composer psalm
```

Use `composer lint:fix` only when you intentionally want PHP CS Fixer to rewrite files.

---

## Panel and JavaScript

```bash
pnpm lint
pnpm run build:check
pnpm run test:bundle
```

`build:check` rebuilds the Panel assets and fails if the committed output was stale. `test:bundle` performs a fast sanity check on the generated plugin bundle.

---

## Browser tests

Run Playwright with:

```bash
pnpm test:browser
```

Playwright keeps the PHP development server quiet and uses the compact dot reporter by default. Every run writes `playwright-report/`. Failed tests are still explained at the end of the terminal output. Open the full report with `pnpm run test:browser:report`, or rerun with `pnpm run test:browser:debug` to use the list reporter and expose raw PHP server logs. The readiness probe uses `/panel/login`. Frontend tests still verify the actual home page separately.

Global setup resets and seeds the disposable playground before the suite. Global teardown removes the generated user and runtime state afterwards.

Playwright starts a PHP server on a stable repository-specific localhost port by default. Optional environment variables:

- `PLAYWRIGHT_BASE_URL`: use an existing full URL
- `PLAYWRIGHT_WEB_PORT`: override the local server port
- `PLAYWRIGHT_READY_URL`: override the server readiness endpoint
- `PLAYWRIGHT_SERVER_LOGS=1`: show raw PHP server output
- `PLAYWRIGHT_REUSE_SERVER=1`: reuse an already running server
- `KIRBY_USER_EMAIL`: override the test account email
- `KIRBY_USER_PASSWORD`: override the test account password

The fake defaults live in the seed and browser-test code. Environment variables may override them locally. Real production or sandbox credentials must not be used in required pull-request tests.

For local fixture control:

```bash
composer playground:reset
composer playground:seed
```

---

## Documentation and archive hygiene

```bash
pnpm run docs:verify
pnpm run test:archive
```

The archive check verifies runtime files and excludes development state. It also checks synchronized manifest versions, release configuration, the playground PHP minimum and template cleanup before publishing.

---

Next: Continue with [Documentation](./documentation.md)
