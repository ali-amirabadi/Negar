# @negar/lsp

## 1.0.0-rc.1

### Major Changes

- Negar `1.0` release candidate (Phase 3 complete: code steps/callouts, code-from-file, `::: quiz`, `::: only slide/handout`, native Mermaid `flowchart`/`sequenceDiagram`, CSV charts with embedded `.xlsx`, offline vector QR codes, BibTeX citations, Morph/Memory/Algorithm visualizers, custom data-only themes, `negar doctor`, opt-in Plugin API, Agent Skill, and offline landing/docs site).

### Minor Changes

- 5dbbdf7: Accept ADR-0005 and add modular DOM-free Mermaid v13 (`flowchart` and `sequenceDiagram` only; `stateDiagram` deferred) via `::: mermaid`, `::: diagram`, and fenced ` ```mermaid ` blocks. PPTX exports native editable shapes with glued `<p:cxnSp>` connectors (`<a:stCxn>`/`<a:endCxn>`), exact 90-degree bent-connector flip mapping, 8-site ellipse anchoring, and word-wrap-safe diamond text sizing; HTML/PDF exports matching offline inline SVG. Unsupported diagram types and syntax errors emit `NEG-MERMAID-001` with `file:line:column`.
- b031267: Add offline vector QR codes (`::: qr`) powered by `lean-qr@2.7.4` (MIT, 0 deps, browser-safe). PPTX emits a white quiet-zone card with a single merged `<a:custGeom>` dark-module vector shape plus editable BiDi caption; HTML/PDF emits a matching crisp inline `<svg>` with a 4-module quiet zone. Unsafe URL schemes (`javascript:`, `data:`, etc.) are blocked with `NEG-QR-001`.
- 7a21963: Add Phase 3 Stage 3 features with zero new dependencies:
  
  - **Magic Move (`transition: morph` + `morph=<id>`):** OOXML `p159:morph` inside `<mc:AlternateContent>` (verified opening cleanly in PowerPoint 16.0 with `EntryEffect=3954`) with `!!<morphId>` shape matching, offline HTML Web Animations API FLIP morph respecting `prefers-reduced-motion`, and LSP completions.
  - **`::: memory`:** Native editable Stack/Heap memory diagram with indexed array cells, RTL mirroring, and glued `<p:cxnSp>` pointer connectors in PPTX plus matching offline inline SVG in HTML.
  - **`::: algorithm mergesort` and `::: algorithm bfs`:** Deterministic step-by-step interactive click groups in PPTX (`<p:grpSp>` + `<p:timing>`) and layered inline SVGs in HTML (`data-anim-id` compatible with Space/Arrow and `--pdf-steps`).
- 0a98136: Add sandboxed data-only custom themes (`P3-4.1`): YAML/JSON theme files with optional `extends` of built-in themes, strict Zod validation (`NEG-THEME-001`), WCAG AA contrast checks (`NEG-THEME-003`), deck-root path traversal protection, and shared resolution across CLI, HTML, PDF, PPTX, LSP, and VS Code preview.

### Patch Changes

- 0199ace: Add code block `steps="1|2-3|4"` and Persian `callout="1: ...|4: ..."` annotations (`P3-1a`) with native editable PPTX step highlight groups/callout pills, matching HTML/PDF `--pdf-steps` click scheduling, `NEG-CODE-001` range validation, and LSP completions.
- 34f8b29: Add sandboxed code-from-file support (`{src=./file lines=10-30}`) reusing the deck-root `IncludeResolver` (`NEG-ASSET-001` on traversal/symlink escape, `NEG-CODE-001` on missing file or invalid/out-of-bounds ranges, `NEG-CODE-002` warning when inline body is overridden) plus LSP completions (`P3-1b`).
- 64ee7e2: Add `::: quiz` slide directive (`P3-1c`) with native editable question/option/highlight/badge/explanation shapes, click-to-reveal animation across PPTX, HTML, PDF (`--pdf-steps`), and VS Code preview, `NEG-QUIZ-001` diagnostics, and LSP snippet/layout completion.
- dfe3662: Add `::: only slide/handout` conditional blocks and CLI `--mode slide|handout` (`-handout` output suffix for handout builds), LSP snippets, and VS Code `Negar: Export Handout PDF` (`P3-1d`).
- 10466c2: Add zero-dependency `::: chart` CSV charts (`bar`, `line`, `pie`) with sandboxed file loading, native OOXML `<c:chartSpace>` parts for PPTX, offline inline SVG for HTML/PDF/Preview, and LSP snippet support.
- f448c1e: Add zero-dependency BibTeX support (`bibliography: ./refs.bib`, `citationStyle: ieee|apa`, inline `[@key]` / `[@k1; @k2]` citations linked to an auto-generated References/مراجع slide, sandboxed path checking, and LSP `@` citation key completion).
- Updated dependencies [ee8790b]
- Updated dependencies [648e9a3]
- Updated dependencies [4718258]
- Updated dependencies [60ee38e]
- Updated dependencies [0199ace]
- Updated dependencies [34f8b29]
- Updated dependencies [64ee7e2]
- Updated dependencies [dfe3662]
- Updated dependencies [5dbbdf7]
- Updated dependencies [10466c2]
- Updated dependencies [b031267]
- Updated dependencies [f448c1e]
- Updated dependencies [7a21963]
- Updated dependencies [322e9cd]
- Updated dependencies [0a98136]
- Updated dependencies [4d71c25]
- Updated dependencies [6de583f]
- Updated dependencies [28079ca]
- Updated dependencies
  - @negar/bidi@1.0.0-rc.1
  - @negar/core@1.0.0-rc.1
  - @negar/pptx@1.0.0-rc.1
  - @negar/cli@1.0.0-rc.1
  - @negar/themes@1.0.0-rc.1

## 0.2.0

### Minor Changes

- ce16638: Add P2-2 IR-only Persian guillemet normalization (`<< >>` -> `«»`), pure Jalali date resolution (`date: jalali` and `date: jalali:YYYY-MM-DD`), deck template variables (`{{title}}`, `{{subtitle}}`, `{{author}}`, `{{date}}`, `{{slide}}`, `{{total}}`), non-destructive ZWNJ lint warnings (`NEG-LINT-002`), LSP Quick Fix and completions, and bump `negar-vscode` to `0.3.0`.
- d8aed59: Add P2-3 slide chrome (`header`, `footer`, user-supplied sandboxed PNG/SVG `logo`, and RTL-aware `progressBar`), Slide Master/Layout editability (`slideLayout2.xml`) with native PowerPoint `<a:fld type="slidenum">` slide numbers, per-slide hide overrides (`{chrome=false}`, `{no-chrome}`, `{header=false}`, `{footer=false}`, `{logo=false}`, `{progress=false}`), overflow height reservation, `NEG-ASSET-002` SVG PPTX warning, LSP completions, and `negar-vscode` v0.4.0.
- 480ca0a: Add P2-4 extra slide layouts (`comparison`, `full-bleed`, `quote`, `timeline`, and auto-generated `toc`) using native editable shapes and text from `DeckIR`: RTL mirroring (flipped by `{dir=ltr}`), `::: comparison` and `::: timeline` directives, pure `blockquote` → `quote` inference, safe local-only `full-bleed` image guards (`NEG-ASSET-001` on external/traversal paths, `NEG-ASSET-002` on SVG PPTX), PNG/JPEG `<a:srcRect>` cover cropping, `#0F0E1A` 72% readability scrim with `onDark` chrome support, native `ellipse` timeline nodes, internal `#slide-N` slide links (`<a:hlinkClick action="ppaction://hlinksldjump"/>` in PPTX + validator checks, interactive jumps in HTML/VS Code Preview, internal anchor links in PDF), dark-theme `<a:hlink>` contrast, LSP completions, and `negar-vscode` v0.5.0. Also document the P2-3 static progress-bar limitation (`ProgressBarFill` requires rebuild after manual PowerPoint reordering).
- 0ff5797: Add `@negar/lsp` language server with live diagnostics (parse, layout overflow, OMML math, Arabic Yeh/Kaf), context-aware completions (frontmatter, `{attrs}`, directives, sandboxed `@include`), and quick fixes.

### Patch Changes

- Updated dependencies [e211ed8]
- Updated dependencies [17ae4cb]
- Updated dependencies [b1cb2d4]
- Updated dependencies [ce16638]
- Updated dependencies [d8aed59]
- Updated dependencies [480ca0a]
- Updated dependencies [e86c8ea]
- Updated dependencies [187ca8d]
- Updated dependencies [34f81bd]
- Updated dependencies [f941cf4]
  - @negar/core@0.2.0
  - @negar/bidi@0.2.0
  - @negar/pptx@0.2.0
  - @negar/cli@0.2.0
  - @negar/themes@0.2.0
