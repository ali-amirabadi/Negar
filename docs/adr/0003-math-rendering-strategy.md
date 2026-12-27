# ADR-0003: Math Rendering Strategy (Native OMML Primary)

- **Status:** Proposed (pending owner manual verification of `out/spike-math-compare.pptx` in Windows desktop PowerPoint)
- **Date:** 2026-12-27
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
- **Round 1 PowerPoint check (owner):** opened with **no Repair**; OMML equations confirmed **editable**; Slide 3a inline OMML rendered inside Persian prose. Slides 2 & 3 showed `"The picture can't be displayed"` because `mathjax-full` already emitted `xmlns="http://www.w3.org/2000/svg"` and the spike injected a duplicate `xmlns` attribute (malformed XML). Fixed + strict `XMLValidator` check added for all `.svg` entries; awaiting Round 2 owner check of Slides 1, 2, and 3.
- **Note for `P2-1`:** always validate embedded `.svg` parts as strict XML inside `validateOoxmlBuffer`, and note that MathJax SVG splits Persian `\text{...}` into individual `<text>` nodes that depend on viewer font fallback.

## Proposed Decision

1. **PPTX primary:** adopt **Native editable OMML** (`<mc:AlternateContent>` + `<a14:m>`) powered by **`remark-math@6.0.0` (MIT)** + **`temml@0.14.1` (MIT)** → browser-safe TypeScript MathML-to-PowerPoint-OMML serializer (evaluating `@quirekit/math-omml` MIT only if it cleanly emits PowerPoint `<a:rPr>`).
2. **PPTX fallback (future opt-in only if needed):** keep SVG image embedding strictly as a documented fallback for unsupported LaTeX macros after owner confirms OMML results.
3. **HTML & PDF output:** use **`temml`** native MathML (100% offline, zero font blobs, MIT, 0 deps) — optionally revisit KaTeX if Playwright PDF rendering shows any Chromium MathML gap in `P2-6`.

## Consequences

- `P2-1` will introduce `MathElement` (display) and inline math spans in `DeckIR` (untouched by BiDi digit/character rewriting).
- `validateOoxmlBuffer` already enforces unique `cNvPr id` across `<mc:Choice>` and `<mc:Fallback>` branches; keep assigning distinct IDs to `<mc:Fallback>` shapes.
- Do not introduce `mathml2omml` (`LGPL-3.0-or-later`) into production packages.
