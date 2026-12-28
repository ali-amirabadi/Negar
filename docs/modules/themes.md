# Built-in Themes (`@negar/themes`)

## Purpose

Provides the built-in browser-safe light (`negar-light`) and dark (`negar-dark`) slide themes aligned with `BRAND.md`, validated against `ThemeSchema` from `@negar/core`, plus the starter and Iranian academic Markdown template registry (`P2-5`).

## Public API

Exported from `packages/themes/src/index.ts`:

- `lightTheme`: default `ThemeTokens` built on Paper (`#FAF7F2`) and Ink (`#1E1B4B`).
- `darkTheme`: `ThemeTokens` built on Night (`#0F0E1A`) and Ink (`#1E1B4B`).
- `DEFAULT_THEME_ID`: `"negar-light"`.
- `themes`: readonly map of theme ID to `ThemeTokens`.
- `listThemes()`: returns `[lightTheme, darkTheme]`.
- `getTheme(id)`: returns the matching `ThemeTokens` or `undefined` (using `Object.hasOwn` to ignore prototype keys).
- **Templates (`src/templates.ts`, `P2-5`):** `DeckTemplate`, `DEFAULT_TEMPLATE_ID` (`"default"`), `templates`, `listTemplates()`, `getTemplate(id)` covering `default`, `lecture`, `thesis-defense`, `paper-presentation`, and `lab-report` (using neutral university placeholders and zero copyrighted emblems or external URLs).

## Usage

```ts
import { getTheme, lightTheme } from "@negar/themes";

const theme = getTheme("negar-dark") ?? lightTheme;
```

## Design Notes

- **Brand fidelity & accessibility:** uses `BRAND.md` foundation colors (`#1E1B4B`, `#6D4AFF`, `#14B8A6`, `#F5A524`, `#FAF7F2`, `#0F0E1A`). Turquoise (`#14B8A6`) and Saffron (`#F5A524`) are reserved for accent bars, shapes, and dark-panel syntax tokens — never small body text on light backgrounds. Unit tests verify WCAG AA contrast (≥ 4.5:1) for `ink`, `inkMuted`, and `codeInk`.
- **Fonts:** specifies `Vazirmatn` (Persian/UI), `Sora` (Latin), and explicit `Courier New` (`codeFontAdvanceRatio: 0.6001` measured across ASCII and 31/31 Persian glyphs in Windows `hmtx`) until `JetBrains Mono` embedding is verified on a clean machine.
- **Browser-safe:** zero `node:` imports and zero third-party dependencies (only `@negar/core`).

## Limitations

- Custom YAML/JSON theme loading and marketplace theme packages are deferred to later phases.

## How to Test

```bash
pnpm lint
pnpm build
pnpm typecheck
pnpm test:coverage
```
