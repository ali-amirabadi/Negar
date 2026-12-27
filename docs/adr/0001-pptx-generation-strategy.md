# ADR-0001: PPTX Generation Strategy

- **Status:** Accepted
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

Phase 0 implemented the exact same 3-slide feasibility deck in `spikes/` under two approaches and validated both structurally (`spikes/src/validate-ooxml.ts` and Microsoft `DocumentFormat.OpenXml 3.5.1` `OpenXmlValidator`) and manually in **Windows desktop PowerPoint (`16.0.20625.20254`)**.

## Options Considered

### Approach A: `pptxgenjs@4.0.1` + `fflate` OOXML post-processing
- Prototype: `spikes/src/spike-pptxgenjs.ts`
- Pros: higher-level helpers for shapes, charts, and tables.
- Cons:
  - Does **not** natively author `p:timing` animations or `p:transition`, requiring XML post-processing anyway.
  - Pulls in `jszip`, `image-size`, and `https` dependencies (`47` ZIP parts including directory entries).
  - TypeScript 7.1.2 `NodeNext` ESM interop requires a constructor cast workaround.
  - **Empirical ECMA-376 bugs (`OpenXmlValidator`: `Errors: 2`):** `pptxgenjs@4.0.1` emits `<p:notesMasterIdLst>` *after* `<p:sldIdLst>` in `ppt/presentation.xml` and emits an unexpected `<a:pPr>` error in `slide2.xml`.
  - **Empirical RTL bug:** emits `marL` instead of `marR` on RTL bullets, and sets non-Arabic charset values (`charset="-120"` / `"-122"`).
  - **Manual PowerPoint verification:** rendered very poorly compared with direct OOXML; rejected.

### Approach B: Direct OOXML writer using `fflate`
- Prototype: `spikes/src/spike-direct-ooxml.ts`
- Pros:
  - Zero `node:` imports; single lightweight MIT dependency (`fflate@0.8.4`).
  - Full control over ECMA-376 element ordering, shape IDs (`cNvPr id`), `p:timing`, `p:transition`, `marR` RTL bullets, `a:cs`/`lang`, and `p:embeddedFontLst`.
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
| Custom OOXML validator | **FAIL** (`p:notesMasterIdLst` order) | **PASS** | **PASS** |
| Microsoft `OpenXmlValidator 3.5.1` | **FAIL (`Errors: 2`)** | **PASS (`Errors: 0`)** | **PASS (`Errors: 0`)** |

## Verification Summary (Windows Desktop PowerPoint `16.0.20625.20254`)

- **Animations & transition:** passed (`Fade` transition + click 1 `Fade` + click 2 `Fly In` from bottom).
- **`spike-direct-ooxml.pptx`:** passed structural and visual checks; selected.
- **`spike-bidi-verified.pptx`:** opened cleanly with **no Repair dialog**; all 4 slides rendered accurately (see [ADR-0002](0002-pptx-bidi-strategy.md)).
- **`spike-pptxgenjs.pptx`:** visually very poor; rejected.
- **`spike-font-embed.pptx` (Vazirmatn EOT `0x00020002`):** **unverified** — `Vazirmatn Medium` was installed on the test machine, so clean-PC verification without any local Vazirmatn font is still pending. Promote font embedding to Phase 1 only after clean-PC verification succeeds.
- **Repair hypothesis note:** `spike-bidi-algo.pptx` triggered a Repair dialog despite returning `Errors: 0` in `OpenXmlValidator`. Removing all 16 standalone `\u202b`/`\u202c` control-char-only `<a:t>` runs coincided with Repair disappearing in `spike-bidi-verified.pptx`. Because no isolated single-variable A/B test was executed, this root cause is recorded as a **hypothesis**, and standalone control-char-only runs are banned as an error in `validate-ooxml.ts`.

## Decision

Adopt **Approach B: Direct OOXML writer with `fflate`** for `packages/pptx`.

## Consequences

- `packages/pptx` emits ECMA-376 OOXML directly using `fflate` and is validated in CI by the cross-platform structural validator (`validate-ooxml`).
- No `pptxgenjs` or `jszip` dependency will enter production packages.
- Bidirectional text handling in PPTX follows [ADR-0002](0002-pptx-bidi-strategy.md).
- Font embedding remains marked **unverified** until tested on a clean system without `Vazirmatn` installed (and optionally tested with `JetBrains Mono` embedded for code blocks).
