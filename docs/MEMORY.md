# Project Memory

## Current state
- Phase: **Phase 0 (feasibility)** — **ADR-0001 accepted (Approach B: direct OOXML + `fflate`)**, but **Phase 0 gate is still OPEN** (do NOT enter Phase 1 yet).
- Repository: `https://github.com/ali-amirabadi/Negar.git` (public, Git `sha1`, migrated from `Negar-old` with owner's GitHub noreply email).
- Original Persian source docs (`Project-Description.md`, `BRAND.fa.md`) remain local-only in `.git/info/exclude` (never committed).
- Merged PRs on `develop`:
  - PR #1 (`docs/repo-sha1-migration`): updated docs for SHA-1 migration.
  - PR #2 (`chore/repo-phase0-fonts`): official `Vazirmatn v33.003` & `JetBrains Mono v2.304` (SIL OFL 1.1, `OS/2.fsType=0`, `GSUB`/`GPOS`).
  - PR #3 (`chore/spikes-setup`): isolated `spikes/` workspace (Node 24 native TS, TS `7.1.2` strict, zero postinstall scripts).
  - PR #4 (`feat/spikes-pptxgenjs`): Approach A (`pptxgenjs@4.0.1` + `fflate`) — rejected.
  - PR #5 (`feat/spikes-direct-ooxml`): Approach B (direct OOXML + `fflate`, browser-safe) — **selected**.
  - PR #6 (`test/spikes-ooxml-validator`): cross-platform structural OOXML validator.
  - PR #7 (`ci/repo-macos-push-only`): `.github/scripts/check_hygiene.py`; PRs require `ubuntu-latest` + `windows-latest`; `macos-latest` runs on push to `main`/`develop` and `workflow_dispatch`.
- In progress / closing Phase 0 prep: PR #8 (`feat/spikes-font-embed`), PR #9 (`feat/spikes-bidi-matrix`), PR #10 (`docs/adr-0001-pptx-strategy`).
- Environment: Windows, Git `2.56.0.windows.3`, `gh` `2.108.0`, Node `v24.22.1`, pnpm `12.31.0` (`pnpm.cmd`), PowerPoint `16.0.20625.20254`, no LibreOffice.

## Verified in Windows desktop PowerPoint (2026-12-27)
- Animations and transitions play cleanly (`Fade` transition + click 1 `Fade` + click 2 `Fly In` from bottom).
- **Approach B (`direct OOXML + fflate`) selected**; `spike-pptxgenjs.pptx` rendered very poorly (and `pptxgenjs@4.0.1` emits `<p:notesMasterIdLst>` out of ECMA-376 order + `marL` on RTL bullets).
- **`LRI`/`PDI` (`U+2066..U+2069`) MUST NEVER be emitted in PPTX:** PowerPoint renders them as visible dashed square glyphs and reverses `std::vector<int>` and `O(n log n)`. Isolates are for HTML only.
- Raw mixed prose breaks `std::vector<int>` and `(n - 1)`; single-run `LRM` improved output but still broke `O(1)` and some parentheses.
- Shiki-highlighted code block looks clean, **except** Persian comments containing English (`Merge Sort`, `O(n)`) reorder incorrectly inside `rtl="0"` lines.

## Next step (still Phase 0 — do NOT enter Phase 1)
1. Owner tests `spikes/out/spike-bidi-matrix.pptx` in Windows desktop PowerPoint (12 hard prose cases × 3 methods + 3 code-comment methods).
2. Owner manually types the hard sentences in Windows PowerPoint and saves `spikes/out/powerpoint-reference.pptx` (gitignored); inspect its emitted XML as ground truth for `<a:r>`, `lang`, and `rtl`.
3. Based on empirical results: align `docs/SPEC.md` (isolates for HTML only), decide winning PPTX BiDi + code-comment strategy, add BiDi regression tests, and confirm Phase 0 gate.

## Unverified (needs owner check)
- `spikes/out/spike-bidi-matrix.pptx` visual inspection in Windows PowerPoint.
- Manual PowerPoint-authored reference `.pptx` XML inspection.
- Vazirmatn font embedding (`spike-font-embed.pptx`) on a clean system **without** `Vazirmatn` installed locally (`Vazirmatn Medium` is installed here).
- Owner configuring GitHub branch rulesets (`Required approvals: 0` on both `main` and `develop`; required checks: `Hygiene (ubuntu-latest)` and `Hygiene (windows-latest)`).
- npm/GitHub/Marketplace name availability (`negar` vs scoped; `@1irani/negar` exists on npm) before first publish.

## Owner decisions locked in
- MIT license (2026 Ali Amirabadizadeh); noreply git email; `npm.cmd`/`pnpm.cmd` (do not change ExecutionPolicy).
- Phase order follows `docs/IMPLEMENTATION.md`; lean Phase 1; LaTeX/PDF/extra v1 items moved to Phase 2; SVG logos + math ADR before Phase 2.
- Approach B (direct OOXML writer with `fflate`) accepted in `docs/adr/0001-pptx-generation-strategy.md`.
- Normalization runs on `Deck IR` only (`.md` modified only via `negar lint --fix`; code, math, URLs untouched).
- Primary target: Windows desktop PowerPoint; secondary: PowerPoint Web.
- Changesets from Phase 1; CodeQL after TS code lands; `macos-latest` CI runs on push to `main`/`develop` only.

## Lessons learned
- `gh pr checks --watch` can exit `0` even on failed checks — always verify check `state` values via JSON.
- Official upstream `OFL.txt`/`AUTHORS.txt` contain trailing whitespace; exempt them in CI rather than mutating license files.
- Never trust theoretical Unicode BiDi behavior in PowerPoint without real screenshot testing (`U+2066..U+2069` broke visibly).

## Session log (newest first, keep short)
- 2026-12-27: Merged PR #1–#7; recorded Windows PowerPoint test results in ADR-0001 (Approach B accepted, `LRI`/`PDI` banned in PPTX); added font-embedding spike (PR #8) and BiDi matrix + code-comment spike (PR #9). Phase 0 gate remains open awaiting owner matrix test & manual PowerPoint reference file.
- 2026-12-27: Migrated repo from `Negar-old` (SHA-256) to public SHA-1 `Negar` with noreply email and completed Step 0.
