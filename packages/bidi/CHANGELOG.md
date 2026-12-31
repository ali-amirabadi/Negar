# @negar/bidi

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

### Patch Changes

- ee8790b: Attach leading Latin token prefixes (`--plugin`, `-v`, `-O2`, `./path`, `../path`, `/usr/bin`, `~/dir`, `.env`) in `segmentBidiRuns` when not glued to a preceding Persian letter/digit, fixing reversed tokens in PPTX, HTML, and PDF while preserving normal Persian hyphens and spaced dashes.
- 0199ace: Add code block `steps="1|2-3|4"` and Persian `callout="1: ...|4: ..."` annotations (`P3-1a`) with native editable PPTX step highlight groups/callout pills, matching HTML/PDF `--pdf-steps` click scheduling, `NEG-CODE-001` range validation, and LSP completions.
- 64ee7e2: Add `::: quiz` slide directive (`P3-1c`) with native editable question/option/highlight/badge/explanation shapes, click-to-reveal animation across PPTX, HTML, PDF (`--pdf-steps`), and VS Code preview, `NEG-QUIZ-001` diagnostics, and LSP snippet/layout completion.
- 10466c2: Add zero-dependency `::: chart` CSV charts (`bar`, `line`, `pie`) with sandboxed file loading, native OOXML `<c:chartSpace>` parts for PPTX, offline inline SVG for HTML/PDF/Preview, and LSP snippet support.
- Updated dependencies [648e9a3]
- Updated dependencies [4718258]
- Updated dependencies [0199ace]
- Updated dependencies [34f8b29]
- Updated dependencies [64ee7e2]
- Updated dependencies [dfe3662]
- Updated dependencies [5dbbdf7]
- Updated dependencies [10466c2]
- Updated dependencies [b031267]
- Updated dependencies [f448c1e]
- Updated dependencies [7a21963]
- Updated dependencies [0a98136]
- Updated dependencies [4d71c25]
- Updated dependencies [6de583f]
- Updated dependencies
  - @negar/core@1.0.0-rc.1

## 0.2.0

### Minor Changes

- e211ed8: Add LaTeX math (`$...$` inline and `$$...$$` display) via `remark-math` and `temml` (MIT, 0 deps): native editable PowerPoint OMML (`<mc:AlternateContent>` + `<a14:m>`, never falling back to inline image overlays; `NEG-MATH-001` on unsupported commands), offline HTML MathML, math overflow sizing, animations on formulas and bullets with inline formulas, and strict XML validation of all ZIP entries including embedded `.svg` files.
- ce16638: Add P2-2 IR-only Persian guillemet normalization (`<< >>` -> `«»`), pure Jalali date resolution (`date: jalali` and `date: jalali:YYYY-MM-DD`), deck template variables (`{{title}}`, `{{subtitle}}`, `{{author}}`, `{{date}}`, `{{slide}}`, `{{total}}`), non-destructive ZWNJ lint warnings (`NEG-LINT-002`), LSP Quick Fix and completions, and bump `negar-vscode` to `0.3.0`.
- d8aed59: Add P2-3 slide chrome (`header`, `footer`, user-supplied sandboxed PNG/SVG `logo`, and RTL-aware `progressBar`), Slide Master/Layout editability (`slideLayout2.xml`) with native PowerPoint `<a:fld type="slidenum">` slide numbers, per-slide hide overrides (`{chrome=false}`, `{no-chrome}`, `{header=false}`, `{footer=false}`, `{logo=false}`, `{progress=false}`), overflow height reservation, `NEG-ASSET-002` SVG PPTX warning, LSP completions, and `negar-vscode` v0.4.0.

### Patch Changes

- Updated dependencies [e211ed8]
- Updated dependencies [17ae4cb]
- Updated dependencies [b1cb2d4]
- Updated dependencies [d8aed59]
- Updated dependencies [480ca0a]
  - @negar/core@0.2.0

## 0.1.0

### Minor Changes

- 0fcd165: Add browser-safe `@negar/bidi` package (P1-4) migrated and hardened from the Phase 0 BiDi spike (`O(n)` bracket/quote pairing, direction detection, HTML-only isolates, digits, IR-only Persian normalization, 1,500 `fast-check` runs). Also fix `@negar/core` parser dropping non-HTML generic type parameters (`std::vector<int>`) as inline HTML and shrink recursive `ListElement` declaration output.

### Patch Changes

- Updated dependencies [0fcd165]
- Updated dependencies [524f880]
- Updated dependencies [a450382]
- Updated dependencies [adca75d]
- Updated dependencies [99b14a0]
- Updated dependencies [7bad4d0]
  - @negar/core@0.1.0
