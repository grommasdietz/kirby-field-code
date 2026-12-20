# Release-candidate acceptance

Use this checklist after automated checks pass.

---

## Repository and version

- [ ] The intended semantic version is identical in `composer.json` and `package.json`
- [ ] Composer metadata and lock content validate strictly
- [ ] The README documents Composer and/or manual installation accurately
- [ ] No redundant custom source ZIP or vendor-inclusive release archive is configured
- [ ] GitHub's tag archive exports all required runtime files and excludes development-only files

## Runtime and compatibility

- [ ] Supported PHP versions pass their configured CI checks. Kirby 6 and PHPUnit 12 require PHP 8.3+
- [ ] The playground PHP requirement is not lower than the plugin requirement
- [ ] Node and pnpm versions match `package.json` and `.node-version`
- [ ] Compiled Panel assets were rebuilt from current source and remain unchanged on verification

## Acceptance and security

- [ ] Fast smoke, unit, integration, bundle, and browser tests pass
- [ ] Documentation links and documented commands pass verification
- [ ] Third-party notices are current
- [ ] No one-time setup files or placeholder identifiers remain
- [ ] No credentials, environment files, databases, accounts, sessions, caches, media, or test artifacts are present
- [ ] Optional real-service smoke tests run separately from required pull-request CI

---

Next: Return to the [Documentation overview](../index.md)
