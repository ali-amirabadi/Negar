# Core IR, Diagnostics, and Theme Schema (`@negar/core`)

## Purpose

Defines the canonical, output-independent `DeckIR` contract, structured `Diagnostic` format, and Zod-validated `ThemeTokens` schema shared by the parser, `bidi`, layout engine, PPTX writer, HTML renderer, themes, and CLI.

## Public API

Exported from `packages/core/src/index.ts`:

- **Diagnostics (`src/diagnostics.ts`):** `DiagnosticSchema`, `SourceLocationSchema`, `DiagnosticSeveritySchema`, `DEFAULT_LOCATION`, `createDiagnostic`, `hasErrors`. Diagnostic codes follow `NEG-<AREA>-<NNN>`.
- **Theme schema (`src/theme.ts`):** `ThemeSchema`, `ThemeTokens`, `ThemeColorsSchema`, `ThemeTypographySchema`, `ThemeSpacingSchema`, `CodePaletteSchema`, `HexColorSchema`, `AspectRatioSchema`, `SlideSizeSchema`, `DEFAULT_SLIDE_SIZES`, `slideSizeForAspectRatio`, `ValidationResult`, `validateTheme`.
- **Deck IR (`src/ir.ts`):** `DeckIRSchema`, `DeckIR`, `DeckMetadataSchema`, `SlideIRSchema`, `SlideChromeSchema` (optional `onDark`), `SlideLayoutTypeSchema` (`title`, `content`, `two-column`, `image`, `table`, `code`, `comparison`, `full-bleed`, `quote`, `timeline`, `toc`, `blank`), `LayoutBoxSchema`, `LayoutRectSchema` (inches), `LayoutZoneSchema` (includes `background`, `quote`, `attribution`, `timeline`, `toc`), `OverflowInfoSchema`, `SlideElementSchema` (`heading` and `text` with optional `fontSizePt`, `color`, `anchor`; `text` with optional `bold`/`italic`; `shape` with `ellipse` and optional `fillOpacity`; `list`, `code`, `math`, `image`, `table`), `ParagraphSchema`, `TextSpanSchema`, `BidiRunSchema`, `CodeElementSchema` (`dir: "ltr"` enforced), `CodeLineSchema`, `CodeCommentSchema`, `AnimationStepSchema`, `ElementAnimationSpecSchema`, `AnimationOriginSchema` (`from` entry origin), `SlideTransitionSchema`, `FontRefSchema`, `ResolvedAssetSchema`, `validateDeckIR`.

## Usage

```ts
import { validateDeckIR, validateTheme } from "@negar/core";

const themeResult = validateTheme(rawTheme);
if (!themeResult.ok) {
  console.error(themeResult.diagnostics);
}

const deckResult = validateDeckIR(rawDeck);
if (!deckResult.ok) {
  console.error(deckResult.diagnostics);
}
```

## Design Notes

- **Browser-safe compilation:** `packages/core/tsconfig.json` inherits `"types": []` and `"lib": ["ES2023"]` with zero `node:` imports.
- **Zod v4 strict alignment:** uses `z.strictObject` and `z.exactOptional` to match TypeScript `exactOptionalPropertyTypes: true` (absent keys are accepted, explicit `undefined` and unknown keys are rejected).
- **Recursive lists via getter syntax:** `ListElementSchema` and `ListItemSchema` use Zod v4 getter properties instead of `z.lazy` type erasure, preserving literal discriminant inference (`kind: "list"`) in `SlideElementSchema`.
- **BiDi & code-comment representation:** `TextSpan.runs` and `CodeComment.runs` store contiguous `fa-IR`/`en-US` runs (per ADR-0002) while `TextSpan.text` stays canonical. `CodeLine.comment` stores `prefix`, `text`, `hasPersian`, and `startCharIndex` so both HTML and PPTX renderers operate solely from `DeckIR` without re-parsing comments.
- **Units:** `LayoutRect` coordinates (`x`, `y`, `w`, `h`) are in **inches** (matching OOXML EMU conversion `Math.round(in * 914400)` and ADR-0002 drift measurements). `SlideSize` defaults to `13.333 × 7.5 in` (`16:9`) or `10 × 7.5 in` (`4:3`).
- **Explicit code font:** `ThemeTypography.codeFont` accepts any non-empty font name string, with optional `codeFontAdvanceRatio` for deterministic comment offset calculation (see ADR-0002).
- **Validation dependency:** `zod@4.6.7` (MIT), selected in `docs/IMPLEMENTATION.md`.

## Limitations

- Schema validation reports `DEFAULT_LOCATION` (`1:1`) because standalone IR/theme objects do not carry source AST line maps. Parser and resolver passes attach real source `line`/`column` values in P1-3+.
- `ThemeSchema` validates syntax and margin bounds, not contrast ratios (contrast checks are scheduled for Phase 2).
- `@negar/core` is marked `private: true` (`0.0.0`) until npm package naming is finalized before the first publish.

## How to Test

```bash
pnpm typecheck
pnpm build
pnpm test:coverage
pnpm check:licenses
```

`packages/core/src/ir.test.ts` covers diagnostic helpers, valid/invalid theme tokens (colors, IDs, margin overflow, `exactOptional` rejection, unknown keys), and valid/invalid `DeckIR` (nested lists, Persian prose runs, LTR code with Persian inline comment, assets, animations, invalid `irVersion`/`dir`/diagnostic codes).
