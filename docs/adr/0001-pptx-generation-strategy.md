# ADR-0001: PPTX Generation Strategy

- **Status:** Accepted (Phase 0 gate remains open for BiDi and font-embedding verification)
- **Date:** 2026-12-27
- **Deciders:** Repository owner (`@ali-amirabadi`)

## Context

Negar must emit native, editable `.pptx` files with:
- Accurate Persian/English bidirectional text, RTL bullets, and `Vazirmatn` complex-script styling (`a:cs`, `lang="fa-IR"`).
- Left-to-right Shiki-highlighted code blocks with Persian inline comments.
- Real PowerPoint slide transitions (`p:transition`) and click-triggered animations (`p:timing`).
- Optional Persian font embedding (`p:embeddedFontLst` + EOT `.fntdata`).
- Full browser compatibility (no direct `node:` imports in `core`, `bidi`, or `pptx`).
- Deterministic output for golden snapshot tests.

Phase 0 implemented the exact same 3-slide feasibility deck in `spikes/` under two approaches and tested both structurally (`spikes/src/validate-ooxml.ts`) and manually in **Windows desktop PowerPoint (`16.0.20625.20254`)**.

## Options Considered

### Approach A: `pptxgenjs@4.0.1` + `fflate` OOXML post-processing
- Prototype: `spikes/src/spike-pptxgenjs.ts`
- Pros: higher-level helpers for shapes, charts, and tables.
- Cons:
  - Does **not** natively author `p:timing` animations or `p:transition`, requiring XML post-processing anyway.
  - Pulls in `jszip`, `image-size`, and `https` dependencies (`47` ZIP parts including directory entries).
  - TypeScript 7.1.2 `NodeNext` ESM interop requires a constructor cast workaround.
  - **Empirical ECMA-376 bug:** `pptxgenjs@4.0.1` emits `<p:notesMasterIdLst>` *after* `<p:sldIdLst>` in `ppt/presentation.xml` (flagged by `validate-ooxml.ts`).
  - **Empirical RTL bug:** emits `marL` instead of `marR` on RTL bullets, and sets non-Arabic charset values (`charset="-120"` / `"-122"`).
  - **Manual PowerPoint verification:** rendered very poorly compared with direct OOXML (garbled digits/characters observed in secondary preview and broken RTL presentation).

### Approach B: Direct OOXML writer using `fflate`
- Prototype: `spikes/src/spike-direct-ooxml.ts`
- Pros:
  - Zero `node:` imports; single lightweight MIT dependency (`fflate@0.8.4`).
  - Full control over ECMA-376 element ordering, shape IDs (`cNvPr id`), `p:timing`, `p:transition`, `marR` RTL bullets, `a:cs`/`lang`/`altLang`, and `p:embeddedFontLst`.
  - Clean minimal package (`18` ZIP parts without fonts, `20` with embedded Regular+Bold).
  - Deterministic builds (sorted ZIP entry names and fixed `mtime`).
  - Faster and smaller output.
- Cons:
  - Must implement OOXML templates/serializers directly for charts, tables, masters, notes, and images in Phase 1+.

## Measurements (3-Slide Feasibility Deck)

| Metric | Approach A (`pptxgenjs@4.0.1` + `fflate`) | Approach B (Direct OOXML + `fflate`) | Approach B + Vazirmatn Regular & Bold (`.fntdata`) |
|---|---:|---:|---:|
| Build time | `23.5 ms` | `2.8 ms` (`11.6 ms` cold) | `16.3 ms` |
| Output size | `22,863 B` | `11,213 B` | `151,438 B` |
| ZIP parts | `47` | `18` | `20` (`2` `.fntdata`) |
| Deterministic | Yes (after re-zip) | Yes | Yes |
| Browser-safe (no `node:`) | Extra bundling shims | Yes (verified) | Yes (core EOT wrapper) |
| Structural OOXML check | **FAIL** (`p:notesMasterIdLst` order) | **PASS** | **PASS** |

## Manual Windows PowerPoint Findings (2026-12-27)

- **Animations & transition:** worked cleanly (`Fade` transition + click 1 `Fade` + click 2 `Fly In` from bottom).
- **Direct OOXML vs embedded-font output:** visually identical on the test machine (note: font embedding remains **unverified** until tested without `Vazirmatn` installed locally).
- **`pptxgenjs` output:** visually very poor; rejected.
- **Unicode Directional Isolates (`LRI`/`PDI`, `U+2066..U+2069`):** Windows PowerPoint renders them as visible dashed square glyphs (`[LRI]`/`[PDI]`) and reverses text such as `std::vector<int>` and `O(n log n)`. **Rule: never emit `U+2066..U+2069` in PPTX output.** Isolates remain an HTML-only option (to be aligned in `docs/SPEC.md` after BiDi matrix selection).
- **Raw mixed text:** breaks `std::vector<int>` and `(n - 1)`.
- **`LRM` (`U+200E`):** improved output most, but `O(1)` and some parentheses still rendered incorrectly in single-run mode.
- **Highlighted code block:** colors and LTR layout rendered cleanly, **except** Persian comments containing English phrases (`Merge Sort`, `O(n)`) reordered awkwardly inside `rtl="0"` paragraphs.

## Decision

Adopt **Approach B: Direct OOXML writer with `fflate`** for `packages/pptx`.

## Status of Phase 0 Gate

**Not yet passed.** Do **not** begin Phase 1 until:
1. The systematic BiDi matrix spike (`spikes/src/spike-bidi-matrix.ts`) covering 12 hard prose cases and 3 code-comment strategies is tested in Windows PowerPoint.
2. A manual reference `.pptx` typed directly inside Windows PowerPoint is inspected to learn PowerPoint's native `<a:r>` / `lang` / `rtl` structure.
3. The winning BiDi strategy is documented in `docs/SPEC.md` and turned into regression tests.
4. Font embedding is tested on a system without `Vazirmatn` installed (or recorded as deferred to avoid blocking Phase 0).

## Consequences

- `packages/pptx` will be authored directly against ECMA-376 OOXML using `fflate` and validated in CI by the cross-platform structural validator (`validate-ooxml`).
- No `pptxgenjs` or `jszip` dependency will enter production packages.
- Strict separation between HTML BiDi strategy (isolates allowed) and PPTX BiDi strategy (isolates strictly forbidden).
