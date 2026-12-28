# Core Layout Engine (`@negar/core` layout)

## Purpose

Computes deterministic box coordinates (`x`, `y`, `w`, `h` in inches) for all core and Phase 2 layouts (`title`, `content`, `two-column`, `image`, `table`, `code`, `comparison`, `full-bleed`, `quote`, `timeline`, `toc`, `blank`), mirrors multi-column/quote/timeline/TOC layouts in RTL decks (flipped by `{dir=ltr}`), auto-populates `toc` slides with `#slide-N` internal links, reserves chrome bands (`onDark: true` on `full-bleed` when chrome is enabled), detects vertical and horizontal overflow with source-mapped warnings, and produces the canonical `DeckIR`.

## Public API

Exported from `packages/core/src/index.ts`:

- `layoutDeck(deck, options)`: transforms a `ParsedDeck` into a `DeckIR` (`irVersion: "1"`).
  - `options.theme`: validated `ThemeTokens`.
  - `options.assets`: optional resolved assets.
  - `options.measurer`: optional injected `TextMeasurer` (defaults to `createHeuristicTextMeasurer`).
  - `options.extraFonts`: optional extra `FontRef[]` (e.g. embedded fonts).
- `createHeuristicTextMeasurer(codeAdvanceRatioOverride?)`: default metric-based measurer using conservative safety margins (`1.12` Persian, `1.08` Latin) and explicit monospace ratios.
- `measureLineWidthIn(text, fontSizePt, fontKind, codeAdvanceRatio?)`: measures line width in inches with 4-column tab stops and Persian glyph awareness inside code literals.

## Usage

```ts
import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck } from "@negar/core";

const parsed = applyBidiToDeck(parseDeck(markdown));
const ir = layoutDeck(parsed, { theme });
```

## Design Notes

- **Browser-safe & zero extra dependencies:** uses calibrated font-metric heuristics behind an injectable `TextMeasurer` interface so `core` stays fast and WASM-free; a `harfbuzzjs` measurer can plug in later without changing callers.
- **RTL mirroring (`P2-4`):** when `slide.dir === "rtl"` and `theme.rtlMirror === true`, `col-0` sits on the **right** (`two-column`, `comparison`, 2-column `toc`), `quote` accent bar sits on the **right**, horizontal `timeline` runs **right → left**, and vertical `timeline` (6+ items) places the rail on the **right**; `{dir=ltr}` flips all five to left-to-right.
- **Full-bleed readability & chrome:** `full-bleed` places the background image (`fit: "cover"`, or `#1E1B4B` fallback if missing/blocked) and `#0F0E1A` (`72%` opacity) scrim across `0, 0, w, h`, colors overlay text `#FAF7F2`/`#E2E8F0`, defaults chrome off like `title`, and sets `onDark: true` when chrome is explicitly enabled (`{chrome=true}`).
- **Auto-generated `toc`:** collects all non-`title`, non-`toc` slides with headings from the BiDi-processed `deck.slides`, attaches `#slide-N` internal links to badge/title/page-number spans, applies deck `digits` mode, and switches to a 2-column grid for 7+ entries.
- **Overflow diagnostics:** emits `NEG-LAYOUT-001` (vertical overflow), `NEG-LAYOUT-002` (horizontal code/math overflow), and `NEG-LAYOUT-003` (missing columns/items on `comparison`/`timeline`) carrying the original element's `file`, `line`, `column`, and suggested fix.
- **Shared coordinate system:** both PPTX (`EMU = Math.round(in * 914400)`) and HTML (`px = in * 96`) render directly from `LayoutBox.rect` inches.

## Limitations

- Text widths are conservative heuristic estimates rather than full HarfBuzz glyph shaping; small visual differences remain possible across viewers.
- Auto-splitting overcrowded slides is deferred to Phase 2.
- Only two-column headers outside `::: columns` are lifted to the `title` zone; arbitrary multi-row grids are out of scope for Phase 1.

## How to Test

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
```

`packages/core/src/layout/layout.test.ts` tests all core layouts, `validateDeckIR` compliance, RTL vs LTR column mirroring, vertical & horizontal overflow warnings with exact source lines, tab stops & Persian glyphs in code width estimation, and a 30-slide performance test.
