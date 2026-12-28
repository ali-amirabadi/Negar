# Implementation Plan

## Stack
| Area | Choice |
|---|---|
| Language / runtime | TypeScript (strict), current Node.js LTS |
| Monorepo | pnpm workspaces, Turborepo |
| Parser | unified/remark, remark-gfm, remark-math, custom preprocessor |
| Validation | Zod |
| Code / math | Shiki; math engine decided via ADR before Phase 2 (evaluating KaTeX / MathJax SVG) |
| PPTX | Decided in Phase 0: PptxGenJS + post-processing, or own OOXML writer with fflate |
| Text measurement | harfbuzzjs |
| CLI | commander |
| Tests | Vitest, fast-check, Playwright |
| Quality / release | Biome, Changesets, GitHub Actions |
| VS Code | Extension API, esbuild, Webview |
| Later | React + Vite, Tauri, Kotlin (JetBrains), MCP TypeScript SDK |

## Two syntax traps to solve first
- `---` can be a Setext heading in Markdown: split slides before parsing, ignoring code fences.
- `::: columns 60/40` and `+++` are not compatible with remark-directive: write a custom block parser.

Preserve original line numbers in both cases.

## Step 0: Repository setup
1. Inspect the remote; never overwrite existing history. (Public SHA-1 repository at `github.com/ali-amirabadi/Negar`.)
2. Translate `Project-Description.md` to `docs/SPEC.md` and `BRAND.md` to English. Keep original Persian source files outside git via `.git/info/exclude` (`Project-Description.md`, `BRAND.fa.md`) so they never enter history.
3. Add README, LICENSE (MIT, 2026 Ali Amirabadizadeh), community files, `.github/`, initial CI (CodeQL deferred until TypeScript source lands; Changesets starts in Phase 1).
4. Push the initial baseline commit directly to `main`, create `develop`, and deliver all subsequent changes via branches and PRs targeting `develop`.

## Phase 0: Feasibility (in `spikes/`, nothing else before it)
- [ ] PPTX with three mixed Persian/English paragraphs (`rtl="1"`, `a:cs`, `lang="fa-IR"`) including `std::vector<int>`, `O(n log n)`, parentheses, digits (compare raw vs `FSI`/`LRI`+`PDI` vs `LRM`)
- [ ] Left-to-right highlighted code block (with Persian inline comment)
- [ ] Two on-click animations (`p:timing`) and one `p:transition`
- [ ] Compare both PPTX approaches; write an ADR
- [ ] Time-boxed experiment: try embedding Vazirmatn. Must not block Phase 0; if it succeeds, add it to Phase 1, otherwise record findings and continue
- [ ] Cross-platform OOXML structure validation script
- [ ] *(Owner, parallel, non-blocking)* Collect ~20 real sample slides and interview 5 students/TAs

**Gate:** the owner confirms the file opens in **Windows desktop PowerPoint** (primary target; PowerPoint Web is secondary) without repair, text is correct, and animations play.

## Phase 1: Core and CLI (v0.1 — kept lean)
In order, one branch each:
1. Monorepo, Changesets, CodeQL (after TS code lands), and CI
2. `Deck IR` types and theme schema
3. Parser: frontmatter, slide splitting, `{attrs}`, `:::`, safe `@include`
4. `bidi`: direction detection, runs, isolates, digits, IR-only Persian character normalization (`ی`/`ک`; `.md` updated only via `negar lint --fix`; code, math, and URLs untouched)
5. Layout engine and overflow detection
6. PPTX: text, lists, images, tables, code (add font embedding only if Phase 0 succeeds)
7. Entrance animations (appear, fade, fly) and transitions
8. Single-file offline HTML
9. Light and dark themes
10. CLI: `build`, `watch`, `lint`, `new`
11. Examples and quick-start

**Acceptance:** a real course presentation builds to both outputs; 30 slides in under 3 s; snapshot tests for IR and XML.

## Phase 2: VS Code (`v0.2.0` — formerly planned as `v0.5`; `negar-vscode` versioned separately at `0.6.0`)
Pre-phase prerequisites: SVG brand assets (from `Logo/` JPEGs) and math-engine ADR.
Scope: live preview, completion, diagnostics and quick fixes (`lsp`), PDF via Playwright, LaTeX math, header/footer/university logo, progress bar, table of contents, extra layouts (comparison, full-bleed image, quote, timeline), guillemet IR normalization (`<< >>` -> `«»`), university templates, Marketplace packaging readiness (actual Marketplace publish held until npm/marketplace name is finalized and owner approves).
**Gate:** 10 real users — **not yet completed**.

## Phase 3: Technical content (v1.0 — see `docs/PHASE-3-PLAN.md`)
- **Stage 0:** local PowerPoint COM `verify` tool (timeout, open-file safe, PNG export, honest `unverified` labels for animations/editability), full Phase 3 plan, [ADR-0004](adr/0004-plugin-api-strategy.md) (Plugin API — explicit opt-in only), [ADR-0005](adr/0005-mermaid-rendering-strategy.md) (Mermaid).
- **Stage 1:** code steps & callouts, code from file (`{src=... lines=10-30}`, sandboxed), `::: quiz` click-to-reveal, `only slide/handout`.
- **Stage 2:** Mermaid, CSV charts, QR code, BibTeX.
- **Stage 3:** Magic Move / Code Diff, `::: memory`, two algorithm visualizers (`mergesort`, `bfs`).
- **Stage 4:** custom themes, `negar doctor` (overflow/crowding, contrast, alt text, reading order, timing estimate), Plugin API, Agent Skill, docs site (no deploy until owner approves).
**User gates:** Phase 2 ("10 real users") and Phase 3 ("first deck in 15 min") — **not yet completed** (non-blocking).

## Phase 4 and 5
Web/PWA, MCP server, presenter view; then desktop, JetBrains, mobile based on feedback. Create no empty folders for them before Phase 3 is approved.

## Brand assets
The JPEGs in `Logo/` are references only. Produce SVG versions before Phase 2 and get the owner's approval. Ship font licenses with fonts.

## Windows shell note
Do not change PowerShell execution policy; invoke `npm.cmd` and `pnpm.cmd` instead.
