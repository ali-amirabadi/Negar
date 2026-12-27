# Project Memory

## Current state
- Phase: Step 0 (repository setup planning). No `.git` directory locally; no product code written.
- Remote `https://github.com/ali-amirabadi/Negar.git` checked via `git ls-remote`: reachable and empty (exit 0, no refs).
- Docs reviewed: `AGENTS.md`, `Project-Description.md`, `BRAND.md`, `docs/IMPLEMENTATION.md`, `docs/GIT_WORKFLOW.md`, `docs/DEPLOYMENT.md`, `docs/MEMORY.md`, `.github/pull_request_template.md`, `.editorconfig`, `.gitattributes`, `.gitignore`, and all 5 reference JPEGs in `Logo/`.
- Environment snapshot: Windows, Git `2.56.0.windows.3`, Node `v24.22.1`, npm `11.19.1`, Corepack `0.36.0` (resolved pnpm `12.31.0`), Python `3.14.7`, `.NET` and `rustc`/`cargo` present, Microsoft PowerPoint `16.0.20625.20254` installed, LibreOffice not installed, `gh` CLI not installed.
- PowerShell execution policy is `Undefined` (blocks `.ps1` shims; use `npm.cmd`/`pnpm.cmd` unless owner adjusts policy).
- Font check: `Vazirmatn Medium (TrueType)` is already installed on this machine (false-positive risk for font-embedding tests).

## Next step
- Wait for owner approval of:
  1. Prerequisites (real git email, license confirmation, `gh` CLI setup or manual PR flow).
  2. Document conflict resolutions and ambiguities reported in review.
  3. Step 0 tasks (S0-1 through S0-6) and Phase 0 feasibility plan (P0-1 through P0-8).
- After approval, begin Step 0 task S0-1 (`git init`, remote setup, identity verification).

## Unverified (needs owner check)
- PowerPoint opening/rendering/animation tests not yet performed (Phase 0).
- Package/name availability (`negar` and npm scope, GitHub org, VS Code Marketplace) not yet authoritatively verified; `@1irani/negar` exists on npm.
- Exact Vazirmatn release/license/OS2 `fsType` and JetBrains Mono files not yet downloaded or audited.

## Open questions
- License: confirm MIT and copyright holder/year for `LICENSE`.
- Git identity: global `user.name` is set, but global `user.email` is a placeholder (`YOUR_GITHUB_EMAIL`). Needs owner's real email (or GitHub noreply email) before first commit.
- `gh` CLI: install and authenticate, or use push + GitHub web UI PR workflow?
- Resolve doc conflicts:
  - Font embedding priority (`SPEC` v1 vs later vs `IMPLEMENTATION.md` Phase 0 best-effort).
  - LaTeX math and PDF priority (`SPEC` v1 vs `IMPLEMENTATION.md` Phase 2).
  - Dual math engines (`KaTeX` for HTML + `MathJax SVG` for PPTX) vs unified rendering.
  - Scope of Phase 1 Persian transforms (`ی`/`ک`, `<< >>` → `«»`, half-space) — compile-time IR only vs opt-in `--fix`.
  - Phase 1 feature deltas (`SPEC` v1 items like progress bar, header/footer, TOC, extra layouts vs leaner `IMPLEMENTATION.md` Phase 1 list).
  - Approval to delete `Project-Description.md` and Persian `BRAND.md` after English translation review.
  - Timing of SVG vector logo creation (end of Step 0 vs later) and npm scope choice.
  - Confirm PowerPoint versions treated as compatibility targets (desktop Windows 16.x, macOS, Web, LibreOffice, Google Slides).

## Key risks noted
- PPTX BiDi/shaping quirks: verify `LRI`/`PDI` (U+2066-2069) vs `LRM` (U+200E) in PowerPoint, plus `a:cs`, `lang="fa-IR"`, RTL bullets, and Persian comments in LTR code blocks.
- PptxGenJS does not natively author `p:timing` animations or `p:transition`; invalid timing XML triggers PowerPoint Repair dialogs.
- Font embedding (`p:embeddedFontLst` + EOT `.fntdata`) risks broken Arabic shaping if subsetting strips GSUB/GPOS tables, and local Vazirmatn install risks false-positive verification.
- Cross-platform OOXML validation and deterministic ZIP snapshots needed for Ubuntu/Windows/macOS CI.
- CodeQL workflow should wait until JS/TS source exists; Changesets starts with Phase 1 monorepo.

## Lessons learned
- `AGENTS.md` forbids inventing git identity and writing personal data into `MEMORY.md`.
- Always check locally installed fonts before claiming embedded-font tests pass.
- Windows PowerShell execution policy can block `npm`/`pnpm` `.ps1` shims; invoke `.cmd` or document policy option.

## Session log (newest first, keep short)
- 2026-12-27: Initial audit completed (all docs, `Logo/` refs, environment, empty remote, conflicts/risks, Step 0 + Phase 0 plan). Awaiting owner approval; no product code or git init yet.
