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
- **Currency vs inline math (`$` rule):** `maskCurrencyDollars` in `packages/core/src/parser/parse-deck.ts` applies a linear-time (`O(n)`) Pandoc-style single-dollar delimiter guard before `remark-math` parses a chunk:
  - Opening `$` must be immediately followed by a non-whitespace character.
  - Closing `$` must be immediately preceded by a non-whitespace character and **not** immediately followed by an ASCII, Persian, or Arabic-Indic digit (`0-9`, `۰-۹`, `٠-٩`).
  - Therefore ordinary currency text such as `قیمت $5 تا $10`, `هزینه $100 و سود $20`, `($5) و ($10)`, `قیمت $۵ تا $۱۰`, and `نرخ $ 5 تا $ 10` stays plain text, while `\$5` / `\$x\$` always unescapes to literal `$` via CommonMark.
  - Real inline formulas (`$O(n \log n)$`, `$x + 1$`, `$\frac{a}{b}$`) and display blocks (`$$...$$`) continue to parse as math. Fenced code blocks and inline code spans are untouched.
- **Table cells:** when any cell in a table contains inline math, `renderTable` wraps `<p:graphicFrame>` inside `<mc:AlternateContent>` (`<mc:Choice Requires="a14">` holding `<a14:m><m:oMath>` directly inside `<a:tc><a:txBody><a:p>`, and `<mc:Fallback>` holding plain text with a distinct `cNvPr id`). `buildParagraphRunsXml` runs once per cell paragraph so `NEG-MATH-001` is never duplicated. Table row measurement in `measure.ts` also uses `paragraphMetrics` for inline math sizing.
- **Display math animations:** target the `<p:sp>` inside `<mc:Choice Requires="a14">`; `<mc:Fallback>` always allocates a distinct `cNvPr id`.

## Limitations

- Exotic LaTeX packages (`tikz`, `mhchem`, custom macros) are intentionally rejected with `NEG-MATH-001` instead of silently downgrading to image overlays.
- Visual rendering and editability of `out/p2-1-math-sample.pptx` (5 slides: title, inline bullets, display formulas, matrix/roots, Persian `\text{...}`) were **confirmed by the owner** in Windows desktop PowerPoint.
- Visual rendering, editability, and currency-vs-math behavior of `out/p2-1-table-math-sample.pptx` (`<mc:AlternateContent>` wrapping `<p:graphicFrame>` with `<a14:m>` inside `<a:tc>`) were **confirmed by the owner** in Windows desktop PowerPoint (no Repair dialog).
- Whole-table entrance animations (`{anim=...}` right below a GFM table, targeting the `<mc:Choice>` `<p:graphicFrame>` `cNvPr id`) are implemented and structurally validated (`out/p2-1-table-anim-sample.pptx`), awaiting owner confirmation in Windows desktop PowerPoint alongside the next stop report. Unsupported attributes across all block types emit `NEG-PARSE-005` warnings with `file:line:column`.

## How to Test

```bash
pnpm lint
pnpm build
pnpm typecheck
pnpm test:coverage
pnpm test:e2e
```
