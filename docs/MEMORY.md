# Project Memory

## Current state
- Phase: Step 0 complete and approved; repository migrated to public SHA-1 `Negar` repo. Starting Phase 0 (`spikes/`).
- Repository: `https://github.com/ali-amirabadi/Negar.git` (public, Git `sha1` object format).
- History migration (2026-12-27, explicit one-time owner approval): previous private SHA-256 repo was renamed to `Negar-old` (kept untouched on GitHub). History was migrated via binary-safe `git fast-export`/`git fast-import` into a new local SHA-1 repo rewriting author/committer emails to the owner's GitHub noreply address. All 7 commits, dates, messages, merge topology, and file contents (14 files on `main`, 28 on `develop`) matched byte-for-byte; 0 occurrences of the previous email or local Persian originals.
- Original Persian source docs (`Project-Description.md`, `BRAND.fa.md`) are kept locally outside Git via `.git/info/exclude` and were never committed.
- Step 0 history on `Negar` (`main` baseline `a4d76bc`, `develop` head `c175590`; original PR #1–#3 threads live on `Negar-old`):
  - `ci/repo-github-setup` (merge `ef65a86`): `.github/` issue templates, Dependabot (`github-actions`), CODEOWNERS, cross-platform CI hygiene workflow (`actions/checkout v7.0.1` SHA-pinned, Ubuntu/Windows/macOS).
  - `chore/repo-community-files` (merge `e291739`): MIT `LICENSE`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.gitattributes`/`.gitignore` updates.
  - `docs/repo-translate-specs` (merge `c175590`): `docs/SPEC.md`, English `BRAND.md`, aligned `docs/IMPLEMENTATION.md`, `README.md` doc links, memory update.
- Environment: Windows, Git `2.56.0.windows.3`, `gh` `2.108.0` (authenticated), Node `v24.22.1`, npm `11.19.1`, Corepack `0.36.0` (pnpm `12.31.0`), Python `3.14.7`, `.NET`, `rustc`/`cargo`, Microsoft PowerPoint `16.0.20625.20254`, no LibreOffice.
- PowerShell execution policy left untouched (`Undefined`); always use `npm.cmd` and `pnpm.cmd`.
- Local font warning: `Vazirmatn Medium (TrueType)` is already installed on this machine (note `Vazirmatn-Medium.ttf` has family name `Vazirmatn Medium`, distinct from `Vazirmatn` Regular/Bold, but still verify font-embedding carefully to avoid false positives).

## Owner decisions locked in (2026-12-27)
1. License: MIT, copyright 2026 Ali Amirabadizadeh.
2. Git identity uses GitHub noreply email; `gh` authenticated. Never store personal emails/tokens in repo or memory.
3. Keep PowerShell execution policy unchanged; use `npm.cmd` / `pnpm.cmd`.
4. Phase order follows `docs/IMPLEMENTATION.md`. Font embedding in Phase 0 is a time-boxed experiment (must not block Phase 0); promote to Phase 1 only if it succeeds. LaTeX math and PDF move to Phase 2.
5. Keep Phase 1 lean: extra v1 items from original spec (header/footer/logo, progress bar, TOC, extra layouts, guillemet normalization) moved to Phase 2.
6. Normalization runs on `Deck IR` only; `.md` files modified only via `negar lint --fix`; code, math, and URLs never touched.
7. Primary PowerPoint target: Windows desktop PowerPoint. Secondary: PowerPoint Web. Others later.
8. Changesets starts in Phase 1; CodeQL activates after TypeScript source lands.
9. Vector SVG brand assets created before Phase 2; npm/marketplace name finalized before first publish.
10. Math rendering engine decided via ADR before Phase 2.
11. Collecting 20 sample slides and 5 student/TA interviews is owner-led and does not block Phase 0.
12. Branch protection rulesets configured by owner with `Required approvals: 0` on both `main` and `develop`.

## Next step
- Complete Phase 0 (`spikes/`), one branch and PR per task (P0-1 through P0-7), stop at Phase 0 gate with generated `.pptx` samples and Persian verification checklist.

## Unverified (needs owner check)
- PowerPoint opening/rendering/animation/font-embedding tests (Phase 0 gate).
- Owner configuring GitHub branch rulesets (now available on public `Negar` repo) with `Required approvals: 0` on both `main` and `develop`.
- Final npm/GitHub/Marketplace name availability (`negar` vs scoped; `@1irani/negar` already exists on npm) must be checked before first publish.

## Open issues / risks
- PPTX BiDi/shaping (`FSI`/`LRI`+`PDI` vs `LRM`, `a:cs`, `lang="fa-IR"`, RTL bullets, Persian comments in LTR code) must be empirically tested in Windows PowerPoint.
- PptxGenJS lacks native `p:timing` and `p:transition`; Phase 0 compares post-processing vs direct OOXML writer (`fflate`).
- Font embedding (`p:embeddedFontLst` + EOT `.fntdata`) risks broken Arabic shaping if subsetting strips `GSUB`/`GPOS`.

## Lessons learned
- Pipe `git fast-export` / `git fast-import` through raw binary Python parsing (respecting `data <len>` blocks), never PowerShell text pipelines.
- Always check remote `object-format` capability before initializing an empty GitHub repo.
- In PowerShell, never pass Markdown backticks inside double-quoted here-strings (`@"..."@`); use single-quoted here-strings (`@'...'@`) and `--body-file`.
- Keep original Persian files out of Git via `.git/info/exclude` before the first commit so they never enter history.

## Session log (newest first, keep short)
- 2026-12-27: Migrated repo history from private SHA-256 `Negar-old` to public SHA-1 `Negar` with noreply email (`fast-export`/`fast-import`), verified byte-for-byte tree equality, pushed `main` and `develop`, updated docs for SHA-1 and PR refs. Proceeding to Phase 0 (P0-1..P0-7).
- 2026-12-27: Completed Step 0 (governance, CI hygiene, MIT license, community docs, English `SPEC.md`/`BRAND.md`, aligned `IMPLEMENTATION.md`).
