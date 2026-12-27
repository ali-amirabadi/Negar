# Implementation Plan

## Stack
| Area | Choice |
|---|---|
| Language / runtime | TypeScript (strict), current Node.js LTS |
| Monorepo | pnpm workspaces, Turborepo |
| Parser | unified/remark, remark-gfm, remark-math, custom preprocessor |
| Validation | Zod |
| Code / math | Shiki; KaTeX (HTML); MathJax SVG (PPTX) |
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
1. Inspect the remote; never overwrite existing history.
2. Translate `Project-Description.md` to `docs/SPEC.md` and `BRAND.md` to English, then remove the Persian originals after the owner approves.
3. Add README, LICENSE (confirm MIT with the owner), community files, `.github/`, initial CI.
4. Create `main` and `develop`.

## Phase 0: Feasibility (in `spikes/`, nothing else before it)
- [ ] PPTX with three mixed Persian/English paragraphs (`rtl="1"`, `a:cs`, `lang="fa-IR"`) including `std::vector<int>`, `O(n log n)`, parentheses, digits
- [ ] Left-to-right highlighted code block
- [ ] Two on-click animations (`p:timing`) and one `p:transition`
- [ ] Compare both PPTX approaches; write an ADR
- [ ] Try embedding Vazirmatn. It is non-trivial; if it fails, record it and continue
- [ ] OOXML structure validation script

**Gate:** the owner confirms the file opens in PowerPoint without repair, text is correct and animations play.

## Phase 1: Core and CLI (v0.1)
In order, one branch each:
1. Monorepo and CI
2. `Deck IR` types and theme schema
3. Parser: frontmatter, slide splitting, `{attrs}`, `:::`, safe `@include`
4. `bidi`: direction detection, runs, isolates, digits, Persian character normalization
5. Layout engine and overflow detection
6. PPTX: text, lists, images, tables, code
7. Entrance animations (appear, fade, fly) and transitions
8. Single-file offline HTML
9. Light and dark themes
10. CLI: `build`, `watch`, `lint`, `new`
11. Examples and quick-start

**Acceptance:** a real course presentation builds to both outputs; 30 slides in under 3 s; snapshot tests for IR and XML.

## Phase 2: VS Code (v0.5)
Live preview, completion, diagnostics and quick fixes (`lsp`), PDF via Playwright, math, university templates, Marketplace package.

## Phase 3: Technical content (v1.0)
Plugin API, code steps and callouts, Magic Move, QR and CSV charts, BibTeX, Mermaid, two algorithms, `::: memory`, `only slide/handout`, custom themes, Agent Skill, docs site.

## Phase 4 and 5
Web/PWA, MCP server, presenter view; then desktop, JetBrains, mobile based on feedback. Create no empty folders for them before Phase 3 is approved.

## Brand assets
The JPEGs in `Logo/` are references only. Produce SVG versions and get the owner's approval. Ship font licenses with fonts.
