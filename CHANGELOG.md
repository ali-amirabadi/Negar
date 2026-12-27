# Changelog

All notable changes to this project will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> Note: Automated changelog entries via Changesets will be enabled starting in Phase 1 (monorepo setup).

## [Unreleased]

### Added
- Phase 1 monorepo baseline (P1-1): `pnpm` workspace (`packages/*`, isolating Phase 0 `spikes/`), Turborepo v2, strict browser-safe `tsconfig.base.json`, Biome v2, Vitest v5 + V8 coverage thresholds, Changesets v3, dependency license checker (`scripts/check-licenses.ts`) with unit tests, CodeQL workflow, npm Dependabot config, and updated CI workflow (see `docs/modules/monorepo.md`).
- Initial repository baseline with governance docs, editor/git configs, PR template, and reference brand JPEGs.
- GitHub issue templates, Dependabot config (`github-actions`), CODEOWNERS, and cross-platform CI hygiene workflow.
- MIT `LICENSE`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `SECURITY.md`.
