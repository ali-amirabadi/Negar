# Project Memory

## Current state
- Phase: Step 0 complete (pending owner review and approval to start Phase 0). No product code yet.
- Repository initialized locally and pushed to `https://github.com/ali-amirabadi/Negar.git` (private, Git `sha256` object format).
- Original Persian source docs (`Project-Description.md`, `BRAND.fa.md`) are kept locally outside Git via `.git/info/exclude` and were never committed.
- Branches: `main` holds the initial baseline commit only (`2698063`); `develop` integrates Step 0 via PRs:
  - PR #1 (`ci/repo-github-setup`, merged): `.github/` issue templates, Dependabot (`github-actions`), CODEOWNERS, cross-platform CI hygiene workflow (`actions/checkout v7.0.1` SHA-pinned, Ubuntu/Windows/macOS).
  - PR #2 (`chore/repo-community-files`, merged): MIT `LICENSE`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.gitattributes`/`.gitignore` updates.
  - PR #3 (`docs/repo-translate-specs`, Step 0 docs): `docs/SPEC.md`, English `BRAND.md`, aligned `docs/IMPLEMENTATION.md`, `README.md` doc links, and this memory update.
- Environment: Windows, Git `2.56.0.windows.3`, `gh` `2.108.0` (authenticated), Node `v24.22.1`, npm `11.19.1`, Corepack `0.36.0` (pnpm `12.31.0`), Python `3.14.7`, `.NET`, `rustc`/`cargo`, Microsoft PowerPoint `16.0.20625.20254`, no LibreOffice.
- PowerShell execution policy left untouched (`Undefined`); always use `npm.cmd` and `pnpm.cmd`.
- Local font warning: `Vazirmatn Medium (TrueType)` is already installed on this machine (false-positive risk during font-embedding verification).

## Owner decisions locked in (2026-12-27)
1. License: MIT, copyright 2026 Ali Amirabadizadeh.
2. Git identity and `gh` configured by owner (verified before first commit; never store email/tokens in repo or memory).
3. Keep PowerShell execution policy unchanged; use `npm.cmd` / `pnpm.cmd`.
4. Phase order follows `docs/IMPLEMENTATION.md`. Font embedding in Phase 0 is a time-boxed experiment (must not block Phase 0); promote to Phase 1 only if it succeeds. LaTeX math and PDF move to Phase 2.
5. Keep Phase 1 lean: extra v1 items from original spec (header/footer/logo, progress bar, TOC, extra layouts, guillemet normalization) moved to Phase 2.
6. Normalization runs on `Deck IR` only; `.md` files modified only via `negar lint --fix`; code, math, and URLs never touched.
7. Primary PowerPoint target: Windows desktop PowerPoint. Secondary: PowerPoint Web. Others later.
8. Changesets starts in Phase 1; CodeQL activates after TypeScript source lands.
9. Vector SVG brand assets created before Phase 2; npm/marketplace name finalized before first publish.
10. Math rendering engine decided via ADR before Phase 2.
11. Collecting 20 sample slides and 5 student/TA interviews is owner-led and does not block Phase 0.

## Next step
- Stop at end of Step 0 and wait for owner approval to begin Phase 0 (`spikes/`).
- Once approved, start Phase 0 task P0-1 (download official Vazirmatn TTFs + verify `OFL.txt` / `OS/2.fsType`, check JetBrains Mono) and isolated `spikes/` setup.

## Unverified (needs owner check)
- PowerPoint opening/rendering/animation tests not yet run (Phase 0).
- Repository is currently private on GitHub Free, so branch protection / rulesets return HTTP 403 until made public or upgraded to GitHub Pro (owner action).
- Final npm/GitHub/Marketplace name availability (`negar` vs scoped; `@1irani/negar` already exists on npm) must be checked before first publish.
- Vazirmatn and JetBrains Mono files/licenses not yet downloaded or audited.

## Open issues / risks
- GitHub Free private repo blocks rulesets/branch protection (HTTP 403).
- PPTX BiDi/shaping (`FSI`/`LRI`+`PDI` vs `LRM`, `a:cs`, `lang="fa-IR"`, RTL bullets, Persian comments in LTR code) must be empirically tested in Windows PowerPoint.
- PptxGenJS lacks native `p:timing` and `p:transition`; Phase 0 compares post-processing vs direct OOXML writer (`fflate`).
- Font embedding (`p:embeddedFontLst` + EOT `.fntdata`) risks broken Arabic shaping if subsetting strips `GSUB`/`GPOS`, plus false positives from locally installed `Vazirmatn Medium`.
- Repository uses `sha256` Git object format (requires Git 2.30+ and `actions/checkout` v6.0.3+; currently pinned to `v7.0.1`).

## Lessons learned
- Always verify remote `object-format` capability when initializing an empty GitHub repo; this remote uses `sha256`.
- In PowerShell, never pass Markdown backticks inside double-quoted here-strings (`@"..."@`); use single-quoted here-strings (`@'...'@`) and `--body-file`.
- Keep original Persian files out of Git via `.git/info/exclude` before the first commit so they never enter history.

## Session log (newest first, keep short)
- 2026-12-27: Completed Step 0 — initialized `sha256` Git repo with local exclusions for Persian originals, pushed baseline `main` and `develop`, merged PR #1 (`.github/` + 3-OS CI) and PR #2 (MIT license + community files), opened PR #3 (`docs/SPEC.md`, English `BRAND.md`, aligned `docs/IMPLEMENTATION.md`, memory). Awaiting owner approval for Phase 0.
- 2026-12-27: Initial audit of docs, `Logo/` refs, environment, empty remote, conflicts/risks, and Step 0 + Phase 0 plan.
