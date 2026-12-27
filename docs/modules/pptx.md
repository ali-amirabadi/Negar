# PPTX Writer, Highlighter, and Validator (`@negar/pptx`)

## Purpose

Compiles a `DeckIR` into a deterministic, editable OOXML `.pptx` file using Approach B (`fflate`, ADR-0001) and ADR-0002 BiDi rules, with Shiki syntax highlighting and a cross-platform structural OOXML validator.

## Public API

Exported from `packages/pptx/src/index.ts`:

- `renderPptx(deck, options?)`: synchronously converts a `DeckIR` into a deterministic `Uint8Array` `.pptx` archive (zero `node:` imports).
  - `options.codeFont`: explicit code font written into OOXML (default: `theme.typography.codeFont` or `"Courier New"`).
  - `options.codeFontAdvanceRatio`: monospace advance width ratio (default: `0.6001` for `Courier New`).
  - `options.codePersianAdvanceRatio`: advance ratio for Persian glyphs inside code literals before inline comments (default: same as `codeFontAdvanceRatio`, measured as `0.6001` in `Courier New`).
  - `options.tabSize`: tab-stop width for expanding `\t` in emitted code runs and comment offset math (default: `4`).
- `highlightDeckCode(deck, options?)`: async Shiki highlighter helper that populates `CodeLine.tokens` colors while preserving `CodeLine.comment` metadata intact.
- `validateOoxmlBuffer(zipBytes, label)`: browser-safe structural validator checking ZIP integrity, XML well-formedness, `[Content_Types].xml`, relationship integrity/traversal, ECMA-376 ordering, unique `cNvPr`/`cTn` IDs, `a:blip` embeds, `<p:grpSp>` IDs, and forbidding `U+2066..U+2069` isolates and standalone BiDi-control-only `<a:t>` runs as hard **errors**.
- `expandTabsInCode`, `computeCodePartWidthIn`, `inToEmu`, `ptToEmu`, `ptToHundredths`, `escapeXml`, `fixedZipDate`.

## Usage

```ts
import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck } from "@negar/core";
import { highlightDeckCode, renderPptx, validateOoxmlBuffer } from "@negar/pptx";

const ir = layoutDeck(applyBidiToDeck(parseDeck(markdown)), { theme, assets });
const highlighted = await highlightDeckCode(ir);
const pptxBytes = renderPptx(highlighted);
const check = validateOoxmlBuffer(pptxBytes, "deck.pptx");
```

## Design Notes

- **Explicit Windows code font (`Courier New`):** PowerPoint ignores CSS-style font fallback lists. Direct `hmtx` measurements on `C:\Windows\Fonts\` showed:
  - `Courier New`: `adv('M') = 0.6001`, **`meanPersian = 0.6001` (`31/31` glyphs)** — matches `JetBrains Mono` (`0.6000`) within `+0.001 in` at 60 characters and is preinstalled across Windows and macOS.
  - `Consolas`: `adv('M') = 0.5498`, `meanPersian = 0` (`0/31` glyphs — falls back to proportional `Tahoma` `0.6986`).
  Therefore `Courier New` is written explicitly on `<a:latin>`, `<a:ea>`, and `<a:cs>` for code runs until `JetBrains Mono` embedding is verified on a clean machine.
- **Method 3 grouping (`<p:grpSp>`):** every code line with a Persian inline comment groups its LTR `CodePart` (`code + // `) and RTL `CommentBox` (`rtl="1" algn="l"`, zero hidden BiDi controls) inside a `<p:grpSp>` using matching `off`/`chOff` coordinates.
- **Tab and Persian-in-string offsets:** tabs (`\t`) are expanded to spaces on a 4-column grid in both emitted `<a:t>` runs and width math; Persian characters inside strings *before* a comment use `codePersianAdvanceRatio` and are explicitly tested.
- **ADR-0001/ADR-0002 compliance:** omits `altLang` on `<a:rPr>`, uses `marR` (not `marL`) on RTL bullets, strips any `U+2066..U+2069` isolates before writing XML, sorts ZIP entry names, and uses a fixed UTC `mtime`.
- **Dependencies:** `@negar/core`, `@negar/bidi`, `fflate@0.8.4` (MIT), `fast-xml-parser@5.12.2` (MIT), `shiki@4.8.2` (MIT).

## Limitations

- Entrance animations (`p:timing`) and slide transitions (`p:transition`) are implemented in **P1-7**.
- Font embedding (`p:embeddedFontLst` + `.fntdata`) remains disabled pending clean-machine verification of `spike-font-embed.pptx`.
- Joined Arabic/Persian shaping inside `Courier New` can differ slightly from isolated `0.6001` glyph advance widths; verify visually in Windows desktop PowerPoint (Stop #2 checklist).
- Visual rendering in PowerPoint is **unverified** until confirmed by the repository owner.

## How to Test

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
```

`packages/pptx/src/pptx.test.ts` tests tab expansion, Persian-in-string offsets, full `.md → PPTX → validateOoxmlBuffer` with PNG media/table/notes/RTL bullets/Shiki/`<p:grpSp>`, determinism, XML snapshot, missing-asset fallback, and negative validator rules.
