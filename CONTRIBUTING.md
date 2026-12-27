# Contributing to Negar

Thank you for your interest in contributing to Negar!

## Before You Start

Please read:
- [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) for phase order and stack choices.
- [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md) for branching, commit, and PR conventions.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations.

## Language Policy

Everything committed to this repository must be in **English**: code, identifiers, comments, documentation, commit messages, branches, PRs, and issues. The only exception is Persian content used as product data (test fixtures, examples, and RTL samples).

## Development Workflow

1. Branch from `develop` using the naming convention in [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md) (for example, `feat/core-slide-splitter` or `docs/repo-readme`).
2. Keep changes focused: one logical change per PR.
3. Follow **Conventional Commits** (`<type>(<scope>): <imperative summary, max 72 chars>`).
4. Write or update tests and module documentation (`docs/modules/<name>.md`) when changing code.
5. Starting in Phase 1, add a Changeset for user-facing package changes.
6. Run lint, typecheck, tests, and build locally before pushing.
7. Open a PR targeting `develop` and fill out the PR template. Merge only after CI is green, using a merge commit.

### Windows Note

If PowerShell blocks `npm.ps1` or `pnpm.ps1` due to execution policy, use `npm.cmd` and `pnpm.cmd` instead of weakening system policy.

## Engineering Rules

- **Strict TypeScript**; avoid unjustified `any`.
- **Browser compatibility**: `core`, `bidi`, and `pptx` must not import `node:` modules directly; inject file access.
- **Single source of truth**: all outputs are generated strictly from `Deck IR`.
- **Diagnostics**: errors include a code, line, column, and suggested fix.
- **Security**: block path traversal (including `@include`), sanitize HTML/SVG, and never execute code found in slides.
- **Dependencies**: justify every new dependency and verify its license is compatible with MIT.
- **Fonts**: source only from official repositories under verified open licenses (e.g., SIL OFL 1.1) and ship license files alongside fonts.
- **Normalization**: automatic Persian normalization runs on the IR only; source `.md` files are modified only when the user explicitly runs `negar lint --fix`. Code, math, and URLs are never rewritten.
- **PowerPoint verification**: structural OOXML tests are necessary but not sufficient. Real rendering and animation checks require confirmation in Microsoft PowerPoint on Windows (primary target; PowerPoint Web is secondary).

## Repository Note (SHA-256)

This repository uses Git's `sha256` object format (64-character commit hashes). Contributors need Git 2.30+ (Git 2.41+ recommended).
