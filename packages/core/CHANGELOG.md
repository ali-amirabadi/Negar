# @negar/core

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
