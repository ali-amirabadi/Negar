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
- `buildTransitionXml(transition)`: emits ECMA-376 `<p:transition>` for `fade`, `push`, `wipe`, `split`, `cut` (omitted for `none`).
- `buildSlideTimingXml(steps, targets)`: emits ECMA-376 `<p:timing>` with `clickEffect`, `withEffect`, and `afterEffect` sequencing, exact `delayMs`/`durationMs`, `appear`/`fade`/Float In (`presetID="42"` for directional `fade-*`)/`fly` (`presetID="2"`), paragraph-by-paragraph bullet builds (`<p:txEl><p:pRg st="i" end="i"/></p:txEl>` + `<p:bldP build="p"/>`), and safe `<p:grpSp>` animation targeting without `<p:bldP>` on groups.
- `validateOoxmlBuffer(zipBytes, label)`: browser-safe structural validator checking ZIP integrity, XML well-formedness, `[Content_Types].xml`, relationship integrity/traversal, ECMA-376 ordering, unique `cNvPr`/`cTn` IDs, `a:blip` embeds, `<p:grpSp>` IDs, `<p:bldP>` restricted to `<p:sp>` text shapes only, and forbidding `U+2066..U+2069` isolates and standalone BiDi-control-only `<a:t>` runs as hard **errors**. Also reports `withEffectCount`, `afterEffectCount`, `paragraphRangeCount`, and `floatPresetCount`.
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
- **Method 3 grouping (`<p:grpSp>`):** every code line with a Persian inline comment groups its LTR `CodePart` (`code + // `) and RTL `CommentBox` (`rtl="1" algn="l"`, zero hidden BiDi controls) inside a `<p:grpSp>` using matching `off`/`chOff` coordinates. When an animation targets a `CodeElement`, the entire code block (card, highlight strips, plain lines, and commented-line groups) is wrapped in an outer `<p:grpSp>` so code and comments move together as one object.
- **Animations & transitions (`src/timing.ts`, P1-7):**
  - `fade` without `from` maps to plain Fade (`presetID="10"`).
  - Directional `fade-*` (e.g. `fade-up` -> `{ effect: "fade", from: "bottom" }`) maps to PowerPoint **Float In** (`presetID="42"` with fade filter + `0.08` linear `ppt_y`/`ppt_x` drift), never degrading to plain Fade.
  - `fly` maps to PowerPoint Fly In (`presetID="2"`, subtypes `top=1`, `right=2`, `bottom=4`, `left=8`).
  - Bullet animations target individual `<a:p>` indices via `<p:txEl><p:pRg st="i" end="i"/></p:txEl>` with one `<p:bldP build="p"/>` per animated list shape.
  - `click` starts a new outer click group; `with` joins the current beat with relative delay; `after` adds a new beat inside the current click group starting at the preceding effect's end offset. If the first animation on a slide is `with`/`after`, it auto-starts on `mainSeq` `onBegin`.
  - `<p:bldP>` is never emitted for `<p:grpSp>`, `<p:pic>`, or `<p:graphicFrame>` shapes (enforced as a validator error to prevent PowerPoint Repair).
- **Tab and Persian-in-string offsets:** tabs (`\t`) are expanded to spaces on a 4-column grid in both emitted `<a:t>` runs and width math; Persian characters inside strings *before* a comment use `codePersianAdvanceRatio` and are explicitly tested.
- **Slide Master / Layout chrome (`P2-3`):** when `header`, `footer`, `logo`, or `progressBar` is configured, `slideLayout2.xml` (`"Content with Chrome"`) holds `DeckHeader`, `DeckFooter`, raster `DeckLogo` (`<p:pic>`), `FooterRule`, and `ProgressTrack` so they are editable in one place in PowerPoint **View → Slide Master**. `{{slide}}` renders as a native PowerPoint `<a:fld type="slidenum">` field (`‹#›`). Title, `full-bleed`, and `{chrome=false}`/`{no-chrome}` slides use blank `slideLayout1.xml`; partial overrides (`{header=false}`, etc.) render only enabled elements on the slide itself. On `full-bleed` slides with explicit `{chrome=true}`, enabled chrome renders **on top** of the scrim in light ink (`#FAF7F2` / `#A78BFA`). Per-slide `ProgressBarFill` grows **right-to-left** on RTL slides and **left-to-right** on LTR slides. SVG logos/full-bleed backgrounds skip `<p:pic>` in PPTX (accompanied by `NEG-ASSET-002` warning from `@negar/cli`).
- **Extra layouts, shapes, cover crop, and internal links (`P2-4`):** supports native `ellipse` preset geometry (`timeline` dots), `<a:alpha>` fill opacity (`full-bleed` `#0F0E1A` 72% scrim), `<a:srcRect>` center-crop for `fit: "cover"` images (matching CSS `object-fit: cover` for PNG & JPEG), element-level `fontSizePt`/`color`/`anchor`/`bold`/`italic`, high-contrast dark-theme `<a:hlink>` (`#A78BFA`), and native internal slide hyperlinks (`<a:hlinkClick r:id="..." action="ppaction://hlinksldjump"/>` referencing `slideN.xml`, deduplicated per slide and verified in `validateOoxmlBuffer`).
- **ADR-0001/ADR-0002 compliance:** omits `altLang` on `<a:rPr>`, uses `marR` (not `marL`) on RTL bullets, strips any `U+2066..U+2069` isolates before writing XML, sorts ZIP entry names, and uses a fixed UTC `mtime`.
- **Dependencies:** `@negar/core`, `@negar/bidi`, `fflate@0.8.4` (MIT), `fast-xml-parser@5.12.2` (MIT), `shiki@4.8.2` (MIT).

## Limitations

- **Native OOXML Charts (`P3-2b`, `src/render-chart.ts`):** emits true native `<c:chartSpace>` parts (`ppt/charts/chartN.xml`) for `bar`, `line`, and `pie` charts with inline literal caches (`<c:strLit>` / `<c:numLit>`), theme palette colors, Persian RTL title/axes/legend, and zero external `.xlsx` workbook. Verified in Windows PowerPoint `16.0` COM via `negar verify` with zero Repair errors. *Limitation:* PowerPoint displays and styles them natively, while editing underlying values requires updating the CSV and recompiling.
- **Static progress bar (`P2-3`):** unlike `{{slide}}` (which uses a native `<a:fld type="slidenum">` field and updates dynamically when slides are moved), `ProgressBarFill` is a **static `<p:sp>` rectangle** baked per slide at compile time with width `(i + 1) / totalSlides`. OOXML has no native dynamic progress-bar field without VBA macros (intentionally avoided for security), so manually reordering, inserting, or deleting slides inside PowerPoint does **not** update the progress bar — rebuild from Markdown to recalculate it.
- Font embedding (`p:embeddedFontLst` + `.fntdata`) remains disabled pending clean-machine verification of `spike-font-embed.pptx`.
- Joined Arabic/Persian shaping inside `Courier New` can differ slightly from isolated `0.6001` glyph advance widths; `stop2-sample.pptx` was confirmed correct by the owner in Windows PowerPoint.
- Transition XML uses ECMA-376 `spd="fast|med|slow"` buckets (`<=300ms`, `301–699ms`, `>=700ms`) instead of vendor-specific `p14:dur` extensions.
- Visual playback of P1-7 animations (`Float In`, bullet `pRg`, nested `<p:grpSp>` code+comment motion, `with`/`after` delays) is **unverified** until confirmed by the repository owner in Windows PowerPoint (Stop #3 checklist).

## How to Test

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
```

`packages/pptx/src/pptx.test.ts` tests tab expansion, Persian-in-string offsets, full `.md → PPTX → validateOoxmlBuffer` with PNG media/table/notes/RTL bullets/Shiki/`<p:grpSp>`, determinism, XML snapshot, missing-asset fallback, and negative validator rules.

## Phase 3 Stage 2 Complete Additions (`P3-2a`, `P3-2b`, `P3-2c`)

- **Embedded chart `.xlsx` workbooks (`src/chart-xlsx.ts`):** zero-dep OOXML SpreadsheetML generator attached to every `bar`, `line`, and `pie` chart (`<c:externalData r:id="..."/>`), enabling PowerPoint **Edit Data** in Excel. Verified via PowerPoint `16.0` COM on all 3 chart types.
- **Native Mermaid diagrams (`src/render-diagram.ts`):** `flowchart` and `sequenceDiagram` render as editable OOXML shapes with glued `<p:cxnSp>` connectors (`<a:stCxn>`/`<a:endCxn>`), proportional `fontScale`, diamond word-wrap guards, and diamond perimeter anchors. Verified 11/11 glued connectors moving with dragged nodes in PowerPoint `16.0` COM.
- **Vector QR shapes (`src/render-qr.ts`):** single merged `<a:custGeom>` dark-module path with `<a:ln w="3175" cap="flat">` eliminating PowerPoint subpixel row seams.

## Phase 3 Stage 3 Additions (`P3-3`, Zero New Dependencies)

- **Magic Move (`src/timing.ts`, `src/render-pptx.ts`):** emits `<mc:AlternateContent><mc:Choice Requires="p159"><p:transition ... p14:dur="..."><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition ...><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>` and names matched shapes `!!<morphId>`. Verified opening cleanly in PowerPoint `16.0` with `EntryEffect=3954` (`ppEffectMorphByObject`), `Dur=0.8`.
- **Memory diagrams (`src/render-memory.ts`):** native editable Stack/Heap panels, indexed array cells, RTL mirroring (Stack right, Heap left), and glued `<p:cxnSp>` pointer connectors (`<a:stCxn>`/`<a:endCxn>`, COM-verified `BeginConnected=-1`, `EndConnected=-1`).
- **Algorithm step groups (`src/render-algorithm.ts`):** stacked opaque editable `<p:grpSp>` layers for `mergesort` and `bfs` wired to `<p:timing>` click triggers, with BFS edges clipped to circle perimeters so arrowheads remain visible.
