# @negar/core

## 1.0.0-rc.1

### Major Changes

- Negar `1.0` release candidate (Phase 3 complete: code steps/callouts, code-from-file, `::: quiz`, `::: only slide/handout`, native Mermaid `flowchart`/`sequenceDiagram`, CSV charts with embedded `.xlsx`, offline vector QR codes, BibTeX citations, Morph/Memory/Algorithm visualizers, custom data-only themes, `negar doctor`, opt-in Plugin API, Agent Skill, and offline landing/docs site).

### Minor Changes

- 0199ace: Add code block `steps="1|2-3|4"` and Persian `callout="1: ...|4: ..."` annotations (`P3-1a`) with native editable PPTX step highlight groups/callout pills, matching HTML/PDF `--pdf-steps` click scheduling, `NEG-CODE-001` range validation, and LSP completions.
- 34f8b29: Add sandboxed code-from-file support (`{src=./file lines=10-30}`) reusing the deck-root `IncludeResolver` (`NEG-ASSET-001` on traversal/symlink escape, `NEG-CODE-001` on missing file or invalid/out-of-bounds ranges, `NEG-CODE-002` warning when inline body is overridden) plus LSP completions (`P3-1b`).
- 64ee7e2: Add `::: quiz` slide directive (`P3-1c`) with native editable question/option/highlight/badge/explanation shapes, click-to-reveal animation across PPTX, HTML, PDF (`--pdf-steps`), and VS Code preview, `NEG-QUIZ-001` diagnostics, and LSP snippet/layout completion.
- dfe3662: Add `::: only slide/handout` conditional blocks and CLI `--mode slide|handout` (`-handout` output suffix for handout builds), LSP snippets, and VS Code `Negar: Export Handout PDF` (`P3-1d`).
- 5dbbdf7: Accept ADR-0005 and add modular DOM-free Mermaid v13 (`flowchart` and `sequenceDiagram` only; `stateDiagram` deferred) via `::: mermaid`, `::: diagram`, and fenced ` ```mermaid ` blocks. PPTX exports native editable shapes with glued `<p:cxnSp>` connectors (`<a:stCxn>`/`<a:endCxn>`), exact 90-degree bent-connector flip mapping, 8-site ellipse anchoring, and word-wrap-safe diamond text sizing; HTML/PDF exports matching offline inline SVG. Unsupported diagram types and syntax errors emit `NEG-MERMAID-001` with `file:line:column`.
- 10466c2: Add zero-dependency `::: chart` CSV charts (`bar`, `line`, `pie`) with sandboxed file loading, native OOXML `<c:chartSpace>` parts for PPTX, offline inline SVG for HTML/PDF/Preview, and LSP snippet support.
- b031267: Add offline vector QR codes (`::: qr`) powered by `lean-qr@2.7.4` (MIT, 0 deps, browser-safe). PPTX emits a white quiet-zone card with a single merged `<a:custGeom>` dark-module vector shape plus editable BiDi caption; HTML/PDF emits a matching crisp inline `<svg>` with a 4-module quiet zone. Unsafe URL schemes (`javascript:`, `data:`, etc.) are blocked with `NEG-QR-001`.
- f448c1e: Add zero-dependency BibTeX support (`bibliography: ./refs.bib`, `citationStyle: ieee|apa`, inline `[@key]` / `[@k1; @k2]` citations linked to an auto-generated References/مراجع slide, sandboxed path checking, and LSP `@` citation key completion).
- 7a21963: Add Phase 3 Stage 3 features with zero new dependencies:
  
  - **Magic Move (`transition: morph` + `morph=<id>`):** OOXML `p159:morph` inside `<mc:AlternateContent>` (verified opening cleanly in PowerPoint 16.0 with `EntryEffect=3954`) with `!!<morphId>` shape matching, offline HTML Web Animations API FLIP morph respecting `prefers-reduced-motion`, and LSP completions.
  - **`::: memory`:** Native editable Stack/Heap memory diagram with indexed array cells, RTL mirroring, and glued `<p:cxnSp>` pointer connectors in PPTX plus matching offline inline SVG in HTML.
  - **`::: algorithm mergesort` and `::: algorithm bfs`:** Deterministic step-by-step interactive click groups in PPTX (`<p:grpSp>` + `<p:timing>`) and layered inline SVGs in HTML (`data-anim-id` compatible with Space/Arrow and `--pdf-steps`).
- 0a98136: Add sandboxed data-only custom themes (`P3-4.1`): YAML/JSON theme files with optional `extends` of built-in themes, strict Zod validation (`NEG-THEME-001`), WCAG AA contrast checks (`NEG-THEME-003`), deck-root path traversal protection, and shared resolution across CLI, HTML, PDF, PPTX, LSP, and VS Code preview.
- 4d71c25: Add `negar doctor` (`P3-4.2`): pure `Deck IR` analyzer (`analyzeDeckHealth`) checking overflow/crowding, WCAG AA contrast, image alt text, RTL/LTR reading order, and estimated talk time with `file:line` fixes across CLI (`negar doctor [--json]`) and VS Code (`Negar: Run Deck Doctor`).
- 6de583f: Add the explicit opt-in Plugin API (`P3-4.3`, `ADR-0004`): browser-safe `NegarPlugin` contract and IR validation in `@negar/core`, frontmatter `plugins:` blocking (`NEG-PLUGIN-001`), CLI `--plugin <path>` loader with sandboxed `readDeckFile`, and sample `examples/plugins/badge-plugin.mjs`. VS Code plugin activation is deferred to Phase 4 (unused `negar.trustedPlugins` removed for `v1.0`).

### Patch Changes

- 648e9a3: Fix false `NEG-DOCTOR-001` crowding warnings on `::: quiz` slides by counting generated quiz sub-elements as one logical component, and fix false `NEG-DOCTOR-004` vertical reading-order warnings across multi-column `comparison` zones while still checking cross-column RTL/LTR ordering and intra-column / `title -> body` ordering.
- 4718258: Fix code syntax-highlighting contrast (`highlightDeckCode` now selects `github-dark`/`github-light` from actual `codeBackground` luminance and enforces WCAG >= 4.5:1 token fallback across PPTX, HTML, PDF, and VS Code preview), increase display-math fraction box breathing room, and use high-contrast `#C4B5FD` inline code on dark and `full-bleed` slides.

## 0.2.0

### Minor Changes

- e211ed8: Add LaTeX math (`$...$` inline and `$$...$$` display) via `remark-math` and `temml` (MIT, 0 deps): native editable PowerPoint OMML (`<mc:AlternateContent>` + `<a14:m>`, never falling back to inline image overlays; `NEG-MATH-001` on unsupported commands), offline HTML MathML, math overflow sizing, animations on formulas and bullets with inline formulas, and strict XML validation of all ZIP entries including embedded `.svg` files.
- d8aed59: Add P2-3 slide chrome (`header`, `footer`, user-supplied sandboxed PNG/SVG `logo`, and RTL-aware `progressBar`), Slide Master/Layout editability (`slideLayout2.xml`) with native PowerPoint `<a:fld type="slidenum">` slide numbers, per-slide hide overrides (`{chrome=false}`, `{no-chrome}`, `{header=false}`, `{footer=false}`, `{logo=false}`, `{progress=false}`), overflow height reservation, `NEG-ASSET-002` SVG PPTX warning, LSP completions, and `negar-vscode` v0.4.0.
- 480ca0a: Add P2-4 extra slide layouts (`comparison`, `full-bleed`, `quote`, `timeline`, and auto-generated `toc`) using native editable shapes and text from `DeckIR`: RTL mirroring (flipped by `{dir=ltr}`), `::: comparison` and `::: timeline` directives, pure `blockquote` → `quote` inference, safe local-only `full-bleed` image guards (`NEG-ASSET-001` on external/traversal paths, `NEG-ASSET-002` on SVG PPTX), PNG/JPEG `<a:srcRect>` cover cropping, `#0F0E1A` 72% readability scrim with `onDark` chrome support, native `ellipse` timeline nodes, internal `#slide-N` slide links (`<a:hlinkClick action="ppaction://hlinksldjump"/>` in PPTX + validator checks, interactive jumps in HTML/VS Code Preview, internal anchor links in PDF), dark-theme `<a:hlink>` contrast, LSP completions, and `negar-vscode` v0.5.0. Also document the P2-3 static progress-bar limitation (`ProgressBarFill` requires rebuild after manual PowerPoint reordering).

### Patch Changes

- 17ae4cb: Emit native editable OMML (`<mc:AlternateContent>` wrapping `<p:graphicFrame>`) for inline math inside PPTX table cells, include inline table math in row height measurement, and add a linear-time Pandoc-style single-dollar guard so ordinary currency text (`$5 تا $10`) remains plain text.
- b1cb2d4: Support whole-table `{anim=...}` (and `{dir=...}`) attributes on GFM tables, handle misspelled attrs on code/math fence metadata, and emit `NEG-PARSE-005` warnings with `file:line:column` for unsupported or unknown attributes across all block types.

## 0.1.0

### Minor Changes

- a450382: Add browser-safe layout engine (`layoutDeck`) and overflow detection (`NEG-LAYOUT-001`/`NEG-LAYOUT-002`) with RTL two-column mirroring, 4-column tab stops, and Persian-aware code width estimation (P1-5).
- adca75d: Parser review fixes: language-aware code comment lexer (multi-line strings/blocks, shell `${#x}`, C/Java `i--`/`#include`, Python `//`, unknown languages untouched), safe brace handling with typo warnings, deterministic diagnostic sorting, and IR animation field renamed from `direction` to `from`.
- 99b14a0: Add browser-safe Markdown deck parser (frontmatter, fence-aware `---` slide splitting, `{attrs}`, `:::`/`+++` blocks, code-comment splitting, URL/HTML sanitization, and sandboxed `@include`) (P1-3).

### Patch Changes

- 0fcd165: Add browser-safe `@negar/bidi` package (P1-4) migrated and hardened from the Phase 0 BiDi spike (`O(n)` bracket/quote pairing, direction detection, HTML-only isolates, digits, IR-only Persian normalization, 1,500 `fast-check` runs). Also fix `@negar/core` parser dropping non-HTML generic type parameters (`std::vector<int>`) as inline HTML and shrink recursive `ListElement` declaration output.
- 524f880: Add browser-safe `DeckIR` v1 types, `Diagnostic` format, and Zod v4-validated `ThemeTokens` schema (P1-2).
- 7bad4d0: Implement P1-7 entrance animations and slide transitions in `@negar/pptx` (`appear`, `fade`, directional `fade-*` mapped to Float In `presetID="42"`, `fly`, paragraph-by-paragraph bullet builds via `<p:pRg>` + `<p:bldP build="p"/>`, outer `<p:grpSp>` code+comment group animation without `<p:bldP>` on groups, `click`/`with`/`after` beat sequencing with `delayMs`/`durationMs`, and stricter validator checks). Also add optional `delay=` attribute support in `@negar/core`.
