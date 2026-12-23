# Releasing

The Git tag is the release identifier, while the same explicit version is committed to `composer.json` and `package.json`. Kirby needs the Composer metadata when a plugin is installed from a ZIP or Git submodule.

Semantic Release performs one release transaction:

1. determines the next version from Conventional Commits.
2. updates `CHANGELOG.md`.
3. writes the version to both metadata files.
4. refreshes `composer.lock` without changing dependency versions.
5. commits those release files and creates the tag and GitHub release.

The release job uses the Grommas Dietz GitHub App so it can write the release commit through protected branches. The organization or repository must provide `GD_RELEASE_BOT_CLIENT_ID` as a variable and `GD_RELEASE_BOT_PRIVATE_KEY` as a secret, and the app must be installed for the repository. Pull-request CI does not need these values.

---

## Installation and archives

The boilerplate itself intentionally exports its complete setup surface. During repository cleanup, `tools/cleanup-template.php --apply` replaces `.gitattributes` with the runtime-only policy described below.

For dependency-free plugins, the source ZIP generated automatically for the GitHub tag is the manual installation archive. Do not upload another copy through Actions.

For plugins with unbundled runtime Composer dependencies, support Composer installation only unless there is a deliberate, tested reason to distribute dependencies. Never create vendor-inclusive archives by default.

Compiled Panel assets must be committed because both Composer installs and GitHub source archives need runtime-ready files.

---

## Third-party notices

After changing dependencies, run `php tools/generate-third-party-notices.php` and review [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md). Retain attribution for bundled assets.

## Support of mail apps

`check: email` reads `src/panel/email-support.json`, an extract of the data of [Can I email](https://www.caniemail.com). To update it, run `node tools/update-email-support.mjs` and `pnpm build`. The tool also has the list of mail apps that count, and stops if a note that a message depends on is gone.

## Release checklist

- [ ] `composer.json` and `package.json` contain the same version
- [ ] The README documents the actual supported installation method
- [ ] `composer run verify` passes
- [ ] `pnpm run verify` passes
- [ ] `pnpm run test:archive` passes
- [ ] `THIRD_PARTY_NOTICES.md` is current
- [ ] Generated Panel assets remain unchanged during `pnpm run build:check`
- [ ] No environment files, credentials, accounts, sessions, caches, databases, test artifacts, or local symlinks are present
- [ ] The [release-candidate acceptance checklist](./release-candidate.md) is complete

---

Next: Continue with [Release-candidate acceptance](./release-candidate.md)
