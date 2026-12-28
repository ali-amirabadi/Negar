# ADR-0003: Math Rendering Strategy (Native OMML Primary)

- **Status:** Accepted
- **Date:** 2026-12-27 (Accepted 2026-12-28)
- **Deciders:** Repository owner (`@ali-amirabadi`)

## Context

Phase 2 introduces LaTeX math (`$...$` inline and `$$...$$` display) across Persian-first Markdown decks. Negar must satisfy:

1. **Editable PowerPoint output (primary goal):** instructors and TAs must be able to click and edit formulas directly in PowerPoint's Equation Editor — not only swap static pictures.
2. **Persian inside formulas:** support `\text{...}` containing Persian phrases (e.g., piecewise conditions such as `\text{اگر } n \le 1`).
3. **Inline math in Persian prose:** flow naturally inside RTL `<a:p algn="r" rtl="1"/>` sentences without manual horizontal spacing hacks.
4. **Offline & browser-safe:** zero network requests in HTML/PDF, zero `node:` imports in `core`, `bidi`, `pptx`, or `html`, and permissive licenses only (MIT/Apache-2.0/BSD).

## Options Considered

### Option A (Primary for PPTX): Native Editable OMML (`<a14:m>` inside `<mc:AlternateContent>`)
- **Structure:** each math container wraps `<p:sp>` inside `<mc:AlternateContent>` with `<mc:Choice Requires="a14">` holding `<a14:m><m:oMathPara>` (display) or `<a14:m><m:oMath>` (inline inside `<a:p algn="r" rtl="1"/>`), and `<mc:Fallback>` holding readable plain text (with unique `cNvPr id` values across branches so strict ID validation passes).
- **PowerPoint run properties:** math runs emit DrawingML `<a:rPr>` (`Cambria Math` for symbols/operators), NOT WordprocessingML `<w:rPr>`. Persian `\text{...}` runs emit `<m:rPr><m:nor/></m:rPr>` with `<a:rPr lang="fa-IR"><a:latin typeface="Vazirmatn"/><a:cs typeface="Vazirmatn"/></a:rPr>`.
- **Conversion pipeline candidates (`P2-1`):**
  - `temml@0.14.1` (**MIT**, zero runtime deps, browser-safe) converts LaTeX → MathML in `~7 ms` for 7 formulas, followed by a clean browser-safe TypeScript MathML → PowerPoint OMML serializer.
  - `@quirekit/math-omml@0.4.0` (**MIT**, depends only on `@quirekit/math@0.4.0` MIT) is also noted for evaluation in `P2-1` (must verify it adapts cleanly from Word `<w:rPr>` to PowerPoint `<a:rPr>`).
  - **Rejected:** `mathml2omml@0.5.0` and `@hungknguyen/mathml2omml@0.4.6` are **`LGPL-3.0-or-later`** (disallowed by `scripts/check-licenses.ts`).
- **Pros:** fully editable in PowerPoint, tiny XML (< 4 KB for 7 formulas), resolution-independent, native inline baseline alignment inside RTL Persian paragraphs, 100% browser-safe.
- **Cons:** exotic LaTeX packages (`tikz`, specialized macro libraries) fall outside core MathML/OMML coverage; exact visual rendering of fractions, limits, matrices, Persian `\text{...}`, and RTL inline equations must be confirmed manually in Windows PowerPoint.

### Option B (Comparison / Fallback): MathJax SVG (`asvg:svgBlip` + PNG fallback)
- **Library tested:** `mathjax-full@3.2.2` (**Apache-2.0**, deprecated on npm, pulls 4 transitive deps: `esm`, `mhchemparser`, `mj-context-menu`, `speech-rule-engine`).
- **Structure:** embeds `.svg` via `<asvg:svgBlip>` (`{96DAC541-7B7A-43D3-8B79-37D633B846F1}`) plus a 3× raster PNG fallback in `<a:blip>`.
- **Pros:** handles almost all LaTeX macros identically to browsers.
- **Cons:** **not editable** in PowerPoint; requires a headless browser (Playwright) to rasterize PNG fallbacks (breaks pure browser-safe `@negar/pptx` unless injected); inline formulas inside wrapped Persian sentences cannot automatically align with text wrapping or RTL flow; much larger payload (`~183 KB` for 6 display formulas vs `< 4 KB` OMML); `<text>` nodes inside SVG for Persian `\text{...}` depend on viewer font fallback.

### Option C (HTML / PDF Output): `temml` Native MathML (vs KaTeX HTML)
- `temml@0.14.1` (**MIT**, 0 deps) emits standard MathML directly with zero webfont downloads, keeping offline single-file HTML tiny and preserving full accessibility/copy-paste.
- `katex@0.19.4` (**MIT**) produces crisp HTML output across legacy browsers but ships webfonts that bloat single-file offline HTML unless base64-inlined.

## Spike Measurements (`spikes/src/run-math-compare.ts`)

Tested on 7 fixtures: fraction, summation (`\sum`), limit (`\lim`), `2×2` matrix (`pmatrix`), subscript/superscript, Persian `\text{...}` inside `\begin{cases}`, and two inline formulas inside a Persian sentence.

| Metric | Native OMML (Slide 1 & 3a) | MathJax SVG + PNG 3× (Slide 2 & 3b) |
|---|---:|---:|
| Editable in PowerPoint | **Yes** (Equation Editor) | No (flattened graphic) |
| Inline flow in RTL sentence | **Yes** (native `<a14:m>` inside `<a:p>`) | No (manual spacing/overlay) |
| Conversion time (7 formulas) | `7 ms` (`temml` → MathML) | `31 ms` (`mathjax-full` → SVG, + Chromium PNG) |
| Media payload (6 display formulas) | **~3–4 KB XML** (0 media parts) | `49,053 B` SVG + `133,873 B` PNG (`182,926 B`) |
| Browser-safe (no `node:` / Playwright) | **Yes** | No (needs PNG rasterizer fallback) |
| `validateOoxmlBuffer` | **PASS** (`errors: 0`, `warnings: 0`) | **PASS** (`errors: 0`, `warnings: 0`) |
| License | MIT (`temml`, 0 deps) | Apache-2.0 (`mathjax-full@3.2.2`, deprecated, 4 deps) |

## Verification Status (Windows Desktop PowerPoint)

- **Artifact:** `out/spike-math-compare.pptx` (`392,856 B`, `validatorOk: true`, `svgXmlErrors: []`, `errors: []`, `warnings: []`, `3` slides, `34` parts, `16` media files).
- **Round 2 PowerPoint check (owner, `2026-12-28`):**
  - **Slide 3a (Inline native OMML inside `<a:p rtl="1"/>`):** confirmed **completely correct** and editable (`O(n log n)` and `T(n) = 2T(n/2) + n` flowed naturally inside the Persian sentence).
  - **Slide 3b (SVG/PNG overlay next to text):** the `O(n log n)` graphic **overlapped** adjacent Persian text (`و رابطه‌ی بازگشتی`), confirming empirically that SVG/PNG overlays are unsuitable for inline math. Spike overlay will not be fixed further.
  - **Slide 2:** duplicate-`xmlns` XML bug fixed (`svgXmlErrors: []`).
- **Note for `P2-1`:** always validate **every** XML-based part inside the PPTX ZIP (`.xml`, `.rels`, **and `.svg`**) as strict XML inside `validateOoxmlBuffer`, with a regression test for duplicate `xmlns`.

## Decision (Accepted)

1. **Inline math rule (hard requirement):** **Inline math in PPTX is ALWAYS rendered as native editable OMML (`<a14:m><m:oMath>`) inside `<mc:AlternateContent>` and NEVER falls back to an SVG/PNG image overlaid next to text.** If a LaTeX command is unsupported in OMML, emit a structured diagnostic **error** with `file`, `line`, `column`, and suggested fix (`NEG-MATH-001`).
2. **PPTX display math:** primary strategy is **native editable OMML** (`<mc:AlternateContent>` + `<a14:m><m:oMathPara>`) powered by **`remark-math@6.0.0` (MIT)** + **`temml@0.14.1` (MIT)** → OMML serializer emitting DrawingML `<a:rPr>` (`Cambria Math` for math, `Vazirmatn` + `lang="fa-IR"` + `<m:rPr><m:nor/></m:rPr>` for Persian `\text{...}`). `@quirekit/math-omml@0.4.0` (MIT) vs a custom browser-safe MathML→PowerPoint-OMML converter will be compared directly in `P2-1` and recorded here.
3. **HTML & PDF output:** use **`temml`** native MathML (100% offline, zero font blobs, MIT, 0 deps) — optionally revisit KaTeX if Playwright PDF rendering shows any Chromium MathML gap in `P2-6`.

## `P2-1` Evaluation: `@quirekit/math-omml` vs Custom `temml` → PowerPoint OMML Converter

| Criterion | `@quirekit/math-omml@0.4.0` + `@quirekit/math@0.4.0` | Custom Converter on `temml@0.14.1` (Selected) |
|---|---|---|
| License | MIT (2 packages) | MIT (1 package, **0 transitive deps**) |
| Compressed tarball size | `323 KB` (`228 KB` + `95 KB`) | Already required for offline HTML MathML |
| Emitted run properties | Hardcoded **Word `<w:rPr>`** (`wordRunProperties`) | Native **PowerPoint DrawingML `<a:rPr>`** directly |
| Persian `\text{...}` styling | Requires XML rewrite pass for `fa-IR` + `Vazirmatn` | Emits `<m:rPr><m:nor/></m:rPr>` + `lang="fa-IR"` + `Vazirmatn` directly |
| HTML/PPTX LaTeX dialect parity | Separate LaTeX parser from `temml` | **Single parser (`temml`)** shared by HTML MathML and PPTX OMML |
| Unsupported construct handling | Returns `losses: string[]` | Strict tag allowlist returns `{ ok: false, reason }` → `NEG-MATH-001` error with `file:line:column` |

**Decision (`P2-1`):** Adopt the **custom browser-safe MathML → PowerPoint OMML converter** (`packages/pptx/src/math-omml.ts`) on top of `temml@0.14.1` + `fast-xml-parser` (already a dependency of `@negar/pptx`). Keep `@quirekit/math-omml` noted as a future candidate only if round-trip OMML→LaTeX decoding or Word `.docx` handout export is added in Phase 3+.

## Consequences

- `P2-1` will introduce `MathElement` (display) and inline math spans in `DeckIR` (untouched by BiDi digit/character rewriting).
- `validateOoxmlBuffer` already enforces unique `cNvPr id` across `<mc:Choice>` and `<mc:Fallback>` branches; keep assigning distinct IDs to `<mc:Fallback>` shapes.
- Do not introduce `mathml2omml` (`LGPL-3.0-or-later`) into production packages.
