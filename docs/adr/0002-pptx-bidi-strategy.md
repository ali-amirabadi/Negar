# ADR-0002: PPTX Bidirectional Text Strategy

- **Status:** Accepted
- **Date:** 2026-12-27
- **Deciders:** Repository owner (`@ali-amirabadi`)

## Context

Initial Phase 0 tests in **Windows desktop PowerPoint (`16.0.20625.20254`)** disproved the naive assumption that Unicode Directional Isolates (`FSI`/`LRI`/`PDI`, `U+2066..U+2069`) work everywhere:

1. **`LRI`/`PDI` (`U+2066..U+2069`) in PPTX:** Windows PowerPoint renders them as visible dashed square glyphs (`[LRI]` / `[PDI]`) and reverses spans such as `std::vector<int>` and `O(n log n)`.
2. **Raw single-run mixed prose:** breaks `std::vector<int>` and `(n - 1)`.
3. **Single-run prose with `LRM` (`U+200E`):** improved output but still broke `O(1)` and some parentheses.
4. **Native PowerPoint reference XML (`powerpoint-reference.pptx`, kept local/gitignored):** inspecting text typed directly in Windows PowerPoint showed:
   - **Zero** hidden BiDi control characters anywhere (`LRM`, `RLM`, `LRE`, `RLE`, `PDF`, `LRI`, `PDI`, `FSI`, `ZWNJ`).
   - RTL prose paragraphs use `<a:pPr algn="r" rtl="1"/>`.
   - Separate contiguous `<a:r>` runs with `lang="fa-IR"` for Persian and `lang="en-US"` for English/technical spans (no `altLang`).
   - Parentheses wrapping English phrases (`(Merge Sort)`) were placed inside the `en-US` run.
   - Even manually typed mixed Persian+English code comments inside an LTR (`rtl="0"`) paragraph broke (`//(Merge Sort`, `merge(a, lo, mid, hi)://O(n)`).
5. **Code-comment experiments (`spike-bidi-matrix.pptx` and `spike-bidi-algo.pptx`):**
   - `RLM` at end of comment, separate runs inside `rtl="0"`, `RLE` + segmented `lang` runs + `PDF`, and `RLE` + `LRE...PDF` around English + `PDF` all failed to render all 4 comments properly in Windows PowerPoint.
   - **Only Method 3** (keeping code + `// ` in an `rtl="0"` shape and placing the comment body in a separate `rtl="1"` shape right after `// `, with zero hidden control chars) rendered all 4 comments correctly.
6. **Repair dialog observation (hypothesis):** `spike-bidi-algo.pptx` triggered a PowerPoint Repair dialog even though Microsoft `DocumentFormat.OpenXml 3.5.1` `OpenXmlValidator` returned `Errors: 0`. Its prime structural difference vs `spike-bidi-matrix.pptx` (no Repair) was 16 standalone `<a:r><a:t>\u202b</a:t></a:r>` / `\u202c` control-char-only runs. After removing all hidden BiDi control chars in `spike-bidi-verified.pptx`, PowerPoint opened it with **no Repair dialog** and all 4 slides rendered accurately. Because no isolated single-variable A/B test was run, this root cause is recorded as a **hypothesis**.

## Decision

1. **Separate HTML and PPTX strategies:**
   - **HTML output:** Unicode Directional Isolates (`FSI`/`LRI`/`PDI`) remain allowed and appropriate for browser rendering.
   - **PPTX output:** `U+2066..U+2069` isolates are **strictly forbidden** (enforced as a validator **error**).
   - **Standalone BiDi-control-only `<a:t>` runs** (`[\u200E\u200F\u202A-\u202E]+`) are **strictly forbidden** in PPTX (enforced as a validator **error**).
2. **PPTX RTL prose algorithm (`segmentBidiRuns`, prototyped in `spikes/src/bidi-segment.ts`):**
   - Emit `<a:pPr algn="r" rtl="1"/>` and contiguous `fa-IR` / `en-US` `<a:r>` runs with **zero** hidden BiDi control characters injected.
   - Retain explicit `<a:latin>`, `<a:ea>`, and `<a:cs>` font declarations for cross-viewer safety.
   - General 6-pass rules (no hard-coded sentence patches):
     1. Persian script, `ZWNJ`/`ZWJ`, Persian digits (`۰-۹`/`٠-٩`), and Persian punctuation → `fa-IR`.
     2. Latin letters, ASCII digits (`0-9`), and Greek math letters (`\u0370-\u03FF`, e.g., `Θ`, `Σ`, `α`, `Ω`) → `en-US`.
     3. Balanced `()`, `[]`, `{}`, `"..."`, and attached generic `<...>` (supporting nested generics like `Map<String, List<Integer>>`): if the interior has no `fa-IR` strong char and has `en-US` content (or is empty/whitespace and directly attached to `en-US`, like `int[]`/`foo()`), the entire span including delimiters → `en-US`; otherwise outer delimiters stay `fa-IR` and the interior resolves recursively.
     4. Directly attached suffixes (`%`, `°`, `++`, `--`) right after `en-US` without whitespace → `en-US`.
     5. Neutral/operator/path chars (`_ : / \ . , - + = * & | ^ ~ $ # @ ? ! < > ' %`, math/arrow symbols `\u2100-\u214F`, `\u2190-\u22FF` such as `≤`, `≥`, `→`) and spaces strictly between two `en-US` positions → `en-US`.
     6. Remaining neutrals (including unmatched brackets/quotes, emoji, sentence-ending punctuation, and boundary spaces) take `baseLang` (`fa-IR` for RTL prose). Adjacent runs of identical `lang` are coalesced.
   - Verified in `spikes/src/test-bidi-segment.ts`: 14 exact unit/edge cases + 1,500 `fast-check@5.0.1` property-based runs (lossless round-trip, zero injected hidden controls, non-empty alternating runs, determinism, zero crashes on deep nesting / long inputs).
3. **PPTX inline Persian code comments (fallback Method 3):**
   - Because all tested single-paragraph `rtl="0"` embedding/marker strategies failed in Windows PowerPoint, inline Persian comments containing mixed text use a **separate `rtl="1" algn="l"` text shape** placed immediately after the LTR (`rtl="0"`) `code + // ` shape, segmented with the exact same `segmentBidiRuns` algorithm and zero hidden control characters.

## Known Limitations of Code Comment Method 3

1. **Editability friction:** splitting a commented code line into two separate `<p:sp>` text boxes makes manual editing in PowerPoint harder (repositioning/resizing or copy-pasting the line splits code and comment).
2. **Font-metric coupling:** the comment box's horizontal `x` coordinate depends on the actual rendered advance width of the code font. If the requested font (`JetBrains Mono`) is not installed on the viewer's machine, Windows substitutes a fallback font and the comment shifts relative to `// `.

### Measured Fallback Font Drift vs `JetBrains Mono` (`16 pt`)

Measurements read directly from `hmtx` tables of `assets/fonts/jetbrains-mono/JetBrainsMono-Regular.ttf` and installed Windows fonts (`C:\Windows\Fonts\`):

| Font | `adv('M') / upem` | Drift at 20 chars | Drift at 40 chars | Drift at 60 chars |
|---|---:|---:|---:|---:|
| `JetBrains Mono` (repo) | `0.6000` | `0.000 in` | `0.000 in` | `0.000 in` |
| `Courier New` | `0.6001` | `+0.000 in` | `+0.001 in` | `+0.001 in` |
| `Lucida Console` | `0.6025` | `+0.011 in` | `+0.023 in` | `+0.034 in` |
| `Cascadia Mono` | `0.5859` | `-0.062 in` | `-0.125 in` | `-0.187 in` |
| `Consolas` | `0.5498` | `-0.223 in` | `-0.446 in` | `-0.669 in` |
| `Calibri` (proportional worst-case `'M'`) | `0.8550` | `+1.133 in` | `+2.266 in` | `+3.400 in` |
| `Arial` (proportional worst-case `'M'`) | `0.8330` | `+1.036 in` | `+2.071 in` | `+3.107 in` |
| `Segoe UI` (proportional worst-case `'M'`) | `0.8979` | `+1.324 in` | `+2.648 in` | `+3.973 in` |

*(If PowerPoint falls back to a proportional font like `Calibri`/`Arial`/`Segoe UI`, narrow glyphs shrink while wide glyphs expand, causing severe drift or overlap.)*

### Mitigations Planned for Phase 1+

1. **Embed `JetBrains Mono` (preferred once clean-PC font embedding is verified):** embedding static Regular (+ Bold/Italic as needed) locks the exact `0.6000` advance width across machines. (Subsetting to ASCII + needed symbols can keep file size small.)
2. **Fallback metric matching (when font embedding is off):** default or fall back to **`Courier New`** (`0.6001`, matching `JetBrains Mono` within `0.001 in` even at 60 characters), or compute `x` using `Consolas` (`0.5498`) if targeting Windows `Consolas`.
3. **Grouping in `<p:grpSp>`:** wrap each `CodePart` + `CommentBox` (or entire code block) inside a PowerPoint group shape so users can move/resize the block as a single object.
4. **Alternative comment layout option:** place long mixed Persian comments on their own full-width `rtl="1"` line above the code (or as numbered `callout="line: ..."` annotations in Phase 3), eliminating horizontal offset coupling completely.

## Consequences

- Phase 1 `packages/bidi` implements `segmentBidiRuns` with the full Phase 0 unit + `fast-check` regression suite.
- `packages/pptx` validator enforces banning both `U+2066..U+2069` isolates and standalone BiDi-control-only `<a:t>` runs as hard **errors**.
- `docs/SPEC.md` explicitly distinguishes HTML (isolates) from PPTX (separate `fa-IR`/`en-US` runs, zero hidden control chars).
- Revisit code-comment rendering only if a future PowerPoint version supports single-paragraph RTL embedding cleanly without Repair or ordering bugs.
