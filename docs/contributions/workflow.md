# Workflow

This page covers the core developer workflow for Panel assets, generated files, and dependency updates.

---

## Panel assets

Panel source lives under `src/`. Build production assets with:

```bash
pnpm build
```

kirbyup writes `index.js` and `index.css` at the repository root. Keep generated outputs committed and never edit them manually.

Before committing, verify that the checked-in outputs were already current:

```bash
pnpm run build:check
```

The check snapshots the generated files, rebuilds them, and fails when the build changes the committed output. CI runs it before browser tests, so Playwright exercises code generated from the current source.

Run the development server while iterating:

```bash
pnpm dev
```

---

## kirbyuse

`kirbyuse` is available for Panel composables and type-friendly access to `window.panel`.

```js
import { usePanel } from "kirbyuse";

export default {
  mounted() {
    const panel = usePanel();
    panel.notification.success("kirbyuse is ready.");
  },
};
```

---

## Generated files

Use separate commands for mutation and verification. A generator may update a committed file. Its corresponding check must fail on drift without leaving an accepted change hidden inside linting.

The baseline commands are:

```bash
pnpm run build:check
pnpm run test:bundle
php tools/generate-third-party-notices.php
```

---

## Dependency updates and CI

Update the root development dependencies, playground and Node tooling separately:

```bash
composer run update:dev
composer run playground:update
pnpm run update:dev
```

Review changed manifests and locks, rebuild affected assets and run the repository verification commands in the [testing guide](tests.md). CI and compatibility runs are configured in [ci.yml](../../.github/workflows/ci.yml).

The `.pnpmfile.cjs` hook supplies the TypeScript 6 API to TypeScript ESLint while `check:types` uses the root compiler. Review this bridge when changing the compiler or linter.

## CI and verified dependency updates

[CI](../../.github/workflows/ci.yml) calls the shared [kirby-plugin workflow](https://github.com/grommasdietz/.github) from `grommasdietz/.github`. It runs `composer verify` and `pnpm verify` on PHP 8.3 with Chromium, the PHP compatibility runs listed in `ci.yml`, Conventional Commit checks for pull request titles and commits, and Actionlint. Add new checks to `composer verify` or `pnpm verify`, not to the workflow.

The compatibility runs test the newest PHP version that Kirby supports. Public repositories, whose Actions minutes are free, also test the versions in between.

After all checks pass in the same run, Dependabot patches and stable minor updates are squash-merged for their exact head commit. Majors, pre-1.0 minors and pre-releases stay open for review. The workflow then dispatches CI on `main`, because merges made with the workflow token do not trigger push runs.

## GitHub YAML formatting

Use the repository's locked Prettier version for workflows and Dependabot files.
Run `pnpm run format:github` after editing or generating GitHub YAML.
`pnpm run lint:github` checks it during existing verification.
The scoped `.github/.prettierrc.json` prefers single quotes and two-space
indentation. Prettier may choose double quotes to avoid escaping. Shell, JSON
and GitHub expression quoting follow their own syntax. Do not replace quotes
with a text substitution or format generated lockfiles.

## Releases and dependency schedule

Ordinary dependency updates are grouped monthly. Security updates are grouped separately and are not delayed until the monthly schedule. Use the pnpm version pinned in `package.json`.

Semantic Release runs on `main` after all checks pass. Documentation, CI and dependency-only commits do not publish. Publishing is serialized and not cancelled by a newer run. To retry a failed release, rerun the release job or dispatch CI on `main`.

The release toolchain excludes Semantic Release’s unused npm publishing adapter.
These plugins publish GitHub/Composer releases, not npm packages. CI loads the
actual configured plugin pipeline to verify that publishing remains available.
Re-enable the adapter deliberately if npm publication is introduced.

Third-party notices use `pnpm licenses list --prod --json --long`. The generator
preserves manual notices and fails without replacing them when license collection
fails. It does not download a separate license-reporting tool.

Next: Continue with [Tests](./tests.md)
