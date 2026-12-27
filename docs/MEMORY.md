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
- In progress / latest PR: PR #12 (`feat/spikes-bidi-verified`): CS/math/edge-case rules in `bidi-segment.ts`, `fast-check@5.0.1` property-based tests (14 exact + 1,500 property runs), Repair-suspect cleanup (`spike-bidi-verified.pptx` with zero hidden BiDi control chars), and validator warning for control-char-only runs.
- Previously merged on `develop`: PR #1–#11 (including PR #11 `feat/spikes-bidi-algo`).
- Environment: Windows, Git `2.56.0.windows.3`, `gh` `2.108.0`, Node `v24.22.1`, pnpm `12.31.0` (`pnpm.cmd`), PowerPoint `16.0.20625.20254`, no LibreOffice.

## Verified in Windows desktop PowerPoint (2026-12-27)
- Animations and transitions play cleanly (`Fade` transition + click 1 `Fade` + click 2 `Fly In` from bottom).
- **Approach B (`direct OOXML + fflate`) selected**; `spike-pptxgenjs.pptx` rendered very poorly (and `pptxgenjs@4.0.1` emits `<p:notesMasterIdLst>` out of ECMA-376 order + `marL` on RTL bullets).
- **`LRI`/`PDI` (`U+2066..U+2069`) MUST NEVER be emitted in PPTX:** PowerPoint renders them as visible dashed square glyphs and reverses `std::vector<int>` and `O(n log n)`. Isolates are for HTML only (to be updated in `docs/SPEC.md` after final BiDi sign-off).
- `spike-bidi-matrix.pptx`: no Repair dialog; `LRE`/`PDF` drew NO square boxes; all 3 prose methods (separate `lang` runs, separate runs + `LRM`, `LRE...PDF`) rendered all 12 rows correctly on Slides 1–2; on Slide 3 code comments, Method 2 (`RLE...PDF`) was best but comments #2 and #3 still had ordering issues.
- **Native PowerPoint reference XML (`spikes/out/powerpoint-reference.pptx`, kept local/gitignored — never commit raw):**
  - Zero hidden BiDi control chars anywhere in `slide1.xml` or `slide2.xml`.
  - Prose paragraphs use `<a:pPr algn="r" rtl="1"/>`, NO `altLang`, NO explicit `<a:cs>`/`<a:ea>`, just `<a:rPr lang="fa-IR|en-US" dirty="0"><a:latin typeface="Vazirmatn"/></a:rPr>`.
  - Parentheses around English (`(Merge Sort)`) were placed inside the `en-US` run.
  - Even manually typed mixed code comments (`slide2.xml`, no `rtl` attr -> LTR) broke in PowerPoint (`//(Merge Sort` and `merge(a, lo, mid, hi)://O(n)`).
- `JetBrainsMono-Regular.ttf` exact monospace advance ratio verified from `hmtx`: `600/1000 = 0.6000`.

- `spike-bidi-algo.pptx` Windows PowerPoint result:
  - Slide 1 (12 reference sentences): **all correct**.
  - Slide 2 (10 unseen sentences): **all correct**.
  - Slide 3 (code comments): **only Method 3 (separate `rtl="1"` comment box)** rendered correctly (Methods 1 and 2 failed).
  - **Repair dialog triggered!** Microsoft `OpenXmlValidator` (`DocumentFormat.OpenXml 3.5.1`) returned `Errors: 0` on all 4 spike PPTXs (`matrix`, `algo`, `direct-ooxml`, `font-embed`), and `Errors: 2` on `spike-pptxgenjs.pptx`. The prime difference between `matrix` (no Repair) and `algo` (Repair) was 16 standalone `<a:r><a:t>\u202b</a:t></a:r>` / `\u202c` control-char-only runs. Removed completely in `spike-bidi-verified.pptx` (zero hidden BiDi control chars anywhere).

## Next step (still Phase 0 — do NOT enter Phase 1, do NOT lock BiDi ADR or edit SPEC until Repair-free confirmation)
1. Owner verifies `spikes/out/spike-bidi-verified.pptx` in Windows desktop PowerPoint (no Repair dialog? CS symbols `Θ(n)`, `Σ`, `α`, `≤`, `≥`, `→`, nested/unmatched brackets & quotes, emoji, empty row, Slide 4 Method 3 code comments).
2. Owner checks `spike-font-embed.pptx` on a clean environment without `Vazirmatn` installed (instructions provided in chat).
3. Once owner confirms everything renders cleanly without Repair: finalize `ADR-0001`, add `ADR-0002` (BiDi strategy), update `docs/SPEC.md` (`run`/`lang` in PPTX, isolates HTML-only), and present Phase 0 exit gate report.

## Unverified (needs owner check)
- `spikes/out/spike-bidi-verified.pptx` opening without Repair and visual rendering in Windows PowerPoint.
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
- 2026-12-27: `spike-bidi-algo.pptx` passed all 22 prose sentences and Slide 3 Method 3 in PowerPoint, but triggered a Repair dialog. Investigated with Microsoft `OpenXmlValidator` (0 schema errors), removed standalone `\u202b`/`\u202c` runs, added Greek/math/edge-case rules + `fast-check@5.0.1` tests (14 exact + 1,500 property runs), built `spike-bidi-verified.pptx` (PR #12). Phase 0 gate remains open pending Repair-free confirmation.
- 2026-12-27: Inspected `powerpoint-reference.pptx` (kept gitignored) and `spike-bidi-matrix.pptx` results; built general `bidi-segment.ts` algorithm + `spike-bidi-algo.pptx` (PR #11).
- 2026-12-27: Merged PR #1–#7; recorded Windows PowerPoint test results in ADR-0001 (Approach B accepted, `LRI`/`PDI` banned in PPTX); added font-embedding spike (PR #8) and BiDi matrix + code-comment spike (PR #9).
- 2026-12-27: Migrated repo from `Negar-old` (SHA-256) to public SHA-1 `Negar` with noreply email and completed Step 0.
