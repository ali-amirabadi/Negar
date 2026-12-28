# @negar/bidi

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
