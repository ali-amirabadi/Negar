# LaTeX Math (`P2-1` — `@negar/core`, `@negar/bidi`, `@negar/pptx`, `@negar/html`)

## Purpose

Parses LaTeX math (`$...$` inline and `$$...$$` display) into `DeckIR`, preserves raw LaTeX untouched through `@negar/bidi`, estimates math dimensions for overflow detection, renders offline native MathML in HTML, and renders **native editable PowerPoint OMML** (`<mc:AlternateContent>` + `<a14:m>`) in PPTX per [ADR-0003](../adr/0003-math-rendering-strategy.md).

## Public API

- **`@negar/core`:** `MathElement` (`kind: "math"`, `latex`, `animation?`, `location`), `MathElementSchema`, `InlineStyle.math`, `remark-math@6.0.0` (MIT) parser integration, and math layout sizing in `measure.ts` (`NEG-LAYOUT-001` / `NEG-LAYOUT-002`).
- **`@negar/bidi`:** `applyBidiToDeck` skips `MathElement` and `span.style?.math` completely (never rewrites Arabic chars, digits, or isolates inside LaTeX).
- **`@negar/pptx`:**
  - `latexToOmml(latex, options)`: browser-safe converter (`temml@0.14.1` MIT, `trust: false` → DrawingML PowerPoint OMML with `<a:rPr>` and `Vazirmatn`/`fa-IR` for Persian `\text{...}`).
  - `renderPptxWithDiagnostics(deck, options)`: returns `{ bytes, diagnostics }` emitting `NEG-MATH-001` errors (with `file`, `line`, `column`, and suggestion) for invalid or unsupported LaTeX. **Inline math never falls back to an SVG/PNG overlay.**
  - `validateOoxmlBuffer`: validates strict XML on **all** `.xml`, `.rels`, **and `.svg`** parts (including inside `ppt/media/`), plus checks `<m:t>` for forbidden `U+2066..U+2069` isolates.
- **`@negar/html`:** renders `MathElement` and inline math spans offline as native MathML via `temml@0.14.1` (`trust: false`, zero webfont requests).

## Design Notes

- `@quirekit/math-omml@0.4.0` vs custom converter comparison is recorded in `docs/adr/0003-math-rendering-strategy.md`: custom wins due to single `temml` parser parity, native DrawingML `<a:rPr>`, zero `<w:rPr>` rewriting, and zero extra dependencies.
- Supported OMML MathML tags: `math`, `mrow` (with fence detection → `<m:d>`), `mstyle`, `mpadded`, `mi`, `mn`, `mo`, `mtext` (`<m:nor/>`), `mspace`, `mfrac`, `msup`, `msub`, `msubsup`, `munder`, `mover` (`<m:acc>` / `<m:limUpp>`), `munderover` (`<m:nary>` for `∑`/`∏`/`∫`/`⋃`/`⋂`), `msqrt`, `mroot`, `mtable`/`mtr`/`mtd` (with `left`/`center` alignment). Any other tag returns `{ ok: false }` → `NEG-MATH-001`.
- Display math animations target the `<p:sp>` inside `<mc:Choice Requires="a14">`; `<mc:Fallback>` always allocates a distinct `cNvPr id`.

## Limitations

- Exotic LaTeX packages (`tikz`, `mhchem`, custom macros) are intentionally rejected with `NEG-MATH-001` instead of silently downgrading to image overlays.
- Inline math inside table cells currently emits the plain-text fallback (`runs.fallbackXml`) inside `<a:tc>` rather than wrapping the `<p:graphicFrame>` in `<mc:AlternateContent>`.
- Visual rendering and editability of `out/p2-1-math-sample.pptx` in Windows desktop PowerPoint remain **unverified** until confirmed by the owner at Phase 2 Stop #2.

## How to Test

```bash
pnpm lint
pnpm build
pnpm typecheck
pnpm test:coverage
pnpm test:e2e
```
