# Monorepo, Tooling, and CI (`monorepo`)

## Purpose

Provides the pnpm workspace, Turborepo task graph, strict TypeScript base config, Biome lint/format config, Vitest + V8 coverage setup, Changesets v3 release configuration, dependency license checker, and GitHub Actions CI + CodeQL workflows for Phase 1+.

## Public API / Scripts

Root scripts in `package.json` (on Windows PowerShell, invoke via `pnpm.cmd`):

| Script | Behavior |
|---|---|
| `pnpm build` | Runs `turbo run build` across workspace packages (caches `dist/**`). |
| `pnpm typecheck` | Runs root `tsc --noEmit` plus `turbo run typecheck`. |
| `pnpm lint` | Runs `biome check .` (format, lint, import sorting). |
| `pnpm lint:fix` | Applies safe Biome fixes (`biome check --write .`). |
| `pnpm format` | Formats files with Biome (`biome format --write .`). |
| `pnpm test` | Runs Vitest once (`--passWithNoTests`). |
| `pnpm test:coverage` | Runs Vitest with V8 coverage (`85%` lines/functions/statements, `80%` branches). |
| `pnpm check:licenses` | Runs `scripts/check-licenses.ts` against installed `node_modules` packages. |
| `pnpm changeset` | Creates a Changeset entry via `@changesets/cli` v3. |
| `pnpm version-packages` | Applies pending Changesets version bumps and changelog entries. |

Exported helpers in `scripts/check-licenses.ts`:
- `ALLOWED_SPDX_LICENSES`: documented set of permissive SPDX license identifiers.
- `isAllowedLicense(expression, allowlist?)`: recursive-descent evaluator for single licenses, `OR`, `AND`, and parentheses.
- `evaluateLicenses(records, allowlist?)`: returns `missing-license` and `disallowed-license` violations.
- `collectInstalledPackages(rootDir)`: deduplicated scan of standard, scoped, and `.pnpm` virtual store package manifests (skipping `private: true`).
- `runLicenseCheck(rootDir)`: runs collection + evaluation and returns exit code `0` or `1`.

## Usage

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
pnpm check:licenses
```

## Design Notes

- **`spikes/` isolation:** `pnpm-workspace.yaml` includes only `packages/*`. The Phase 0 `spikes/` directory retains its own lockfile and is excluded from root Biome and TypeScript configs so rejected spike dependencies (`pptxgenjs`) never enter the production lockfile.
- **Browser safety by default:** `tsconfig.base.json` intentionally sets `"types": []` and `"lib": ["ES2023"]`. Node-only packages (such as `cli` and root `scripts/`/`tests/`) opt into `"types": ["node"]`, while `core`, `bidi`, and `pptx` cannot accidentally use Node globals at compile time.
- **Strict compiler options:** `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `isolatedModules`, `verbatimModuleSyntax`, and `erasableSyntaxOnly` (Node 24 native TypeScript stripping compatibility).
- **Biome v2 exclusions:** excludes `spikes`, `assets`, `Logo`, build outputs, and `**/*.md` so Markdown prose documents are not reformatted automatically.
- **Changesets v3:** uses `@changesets/config@4.0.0` schema, `"format": false` (replacing removed v2 `"prettier"` option), `"access": "public"`, and `"baseBranch": "develop"`.
- **CI & security:** all GitHub Actions are pinned to full commit SHAs with least-privilege permissions (`contents: read` default; `security-events: write` only on CodeQL analyze). PR checks run on `ubuntu-latest` and `windows-latest`; `macos-latest` runs on pushes to `main`/`develop` to preserve CI minutes. Dependabot covers both `github-actions` and root `npm`.

## Limitations

- Cross-platform OOXML structural validation is not yet wired into root CI; it will be added in **P1-6** when `packages/pptx` lands.
- `scripts/check-licenses.ts` handles standard SPDX identifiers with `OR`, `AND`, and parentheses, but not `WITH` license exceptions (add support only if a needed dependency uses one).
- Workspace `turbo run build` / `typecheck` execute 0 tasks until P1-2 creates `packages/core`.
- Root `CHANGELOG.md` is updated manually under `[Unreleased]` for pre-package repository setup; package-level changelogs will be generated via Changesets once packages exist.

## How to Test

```bash
pnpm test:coverage
pnpm check:licenses
python .github/scripts/check_hygiene.py
```

`tests/check-licenses.test.ts` tests SPDX expression evaluation (including malformed expressions), violation reporting, deduplicated `.pnpm`/scoped scanning, and CLI exit codes.
