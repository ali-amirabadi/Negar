# ADR-0005: Mermaid Diagram Rendering Strategy

- **Status:** Accepted (Stage 2 — `flowchart` and `sequence` only; `state` deferred)
- **Date:** 2026-12-28
- **Deciders:** Repository owner (`@ali-amirabadi`)

## Context

Phase 3 Stage 2 adds `::: mermaid` (and fenced ` ```mermaid ` compatibility) diagrams across Persian-first Markdown decks. Requirements:
1. **Native, editable PowerPoint shapes (primary goal):** shapes (rectangles, rounded rects, diamonds, ellipses/cylinders), connectors/arrows, and Persian/English labels must be **editable OOXML shapes** in PowerPoint wherever feasible — not flattened raster screenshots.
2. **Offline & browser-safe:** zero external network requests in HTML/PDF/Preview, zero `node:` imports in `core`, `bidi`, `pptx`, or `html`.
3. **Permissive licenses & lean footprint:** MIT/Apache-2.0/BSD only; avoid bloating `negar-vscode`'s `.vsix` or offline single-file HTML.
4. **Honest fallback:** if a diagram type or construct cannot be mapped cleanly to editable OOXML shapes, emit a clear structured warning/error (`NEG-MERMAID-001` with line/column) instead of silently breaking or dropping content.

## Candidates Evaluated (Live npm Registry Metadata, `2026-12-28`)

No package has been installed. Metadata was read directly via `npm view`:

| Option | Package(s) | Latest | License | Unpacked Size | Runtime Deps | DOM-free? | PPTX Editable? |
|---|---|---:|---|---:|---:|---|---|
| **A: Full `mermaid` bundle** | `mermaid` | `13.0.0` | MIT | `16.73 MB` | 37 `@mermaid-js/*` pkgs (0 third-party) | Yes (v13) | Via SVG/AST parse |
| **B: Modular Mermaid v13 (Recommended)** | `@mermaid-js/mermaid-base` + `@mermaid-js/core` + `@mermaid-js/diagram-{flowchart,sequence,state}` | `13.0.0` | MIT | `~3.34 MB` (`308 KB` + `2.19 MB` + `223 KB` + `360 KB` + `260 KB`) | 0 third-party | Yes (v13) | **Yes** — map laid-out nodes/edges to OOXML `<p:sp>` + `<p:cxnSp>` |
| **C: `beautiful-mermaid`** | `beautiful-mermaid` | `1.1.3` | MIT | `2.10 MB` (+ `elkjs`) | `elkjs`, `entities` | Yes | SVG-only (requires SVG→OOXML converter) |
| **D: Custom subset parser + `@dagrejs/dagre`** | `@dagrejs/dagre` (optional) or custom layered layout | `3.1.5` | MIT | `1.45 MB` (+ `496 KB` `graphlib`) or `0 B` | 1 (`graphlib`) or 0 | Yes | **Yes** (direct IR) |

*(Note: `@mermaid-js/shared@13.0.0` is `736 KB`, MIT, if needed by diagram modules; `@mermaid-js/parser@2.0.1` alone is `11.28 MB` and avoided.)*

## Analysis

- **Option A (`mermaid` full)** pulls all 34 diagram types (`16.73 MB` unpacked), massively increasing `.vsix` and install size for niche diagram types rarely used in university slides.
- **Option B (Modular Mermaid v13)** keeps the official Mermaid dialect and parser accuracy with **zero third-party runtime deps** and **~5× smaller footprint** than full `mermaid`. We target the 3 high-value academic diagram types first: **`flowchart`**, **`sequence`**, and **`state`**. Because Mermaid v13 uses a DOM-free core (`@mermaid-js/core`), Stage 2 will:
  1. Verify exact v13 layout/AST export APIs against the installed package (do not guess).
  2. Convert laid-out nodes, edges, arrowheads, and labels into a canonical Negar diagram IR (`DiagramElement` using shapes/lines/text boxes + RTL mirroring awareness when `{dir=rtl}` is requested).
  3. Render **PPTX** as native editable `<p:sp>` shapes, `<p:cxnSp>` / line connectors with `<a:tailEnd type="triangle"/>`, and segmented `fa-IR`/`en-US` text runs (zero BiDi isolates per [ADR-0002](0002-pptx-bidi-strategy.md)).
  4. Render **HTML / PDF / Preview** as clean offline vector SVG generated from the exact same `DiagramElement` coordinates (ensuring HTML↔PPTX layout parity and zero XSS via sanitized text nodes).
  5. Emit `NEG-MERMAID-001` error/warning for unsupported diagram types (e.g., `gantt`, `mindmap`) or parse failures with exact line/column.
- **Option C (`beautiful-mermaid`)** is SVG-focused and adds `elkjs` (heavy JS bundle) without giving direct academic flowchart/sequence shape semantics for PPTX editing.
- **Option D (custom subset parser)** stays at `0 KB` new deps if the owner prefers zero Mermaid dependencies, but risks diverging from standard Mermaid syntax users expect (`subgraph`, edge labels, shape delimiters `[]`, `()`, `{}`, `(())`, etc.).

## Security Considerations

- Mermaid `click` links / `javascript:` URLs and raw HTML inside node labels (`htmlLabels`) must be **stripped/disabled** (`securityLevel: "strict"`, plain-text label extraction only) to prevent XSS in offline HTML and VS Code preview.
- No external font, icon, or stylesheet requests allowed.

## Decision (Accepted — `2026-12-30`)

Adopt **Option B (Modular `@mermaid-js/*` v13: `core` + `diagram-flowchart` + `diagram-sequence`, plus transitive peer `shared`)** emitting a unified `DiagramElement` IR rendered as native editable OOXML shapes/glued connectors in PPTX and matching offline SVG in HTML/PDF.

### Scope & Measured Footprint
- **Included (exact versions pinned):**
  - `@mermaid-js/core@13.0.0` (MIT, `2,185,268 B`, 0 runtime deps)
  - `@mermaid-js/shared@13.0.0` (MIT, `736,426 B`, peer dep, 0 runtime deps)
  - `@mermaid-js/diagram-flowchart@13.0.0` (MIT, `223,479 B`, 0 third-party deps)
  - `@mermaid-js/diagram-sequence@13.0.0` (MIT, `359,970 B`, 0 third-party deps)
  - Total unpacked: **`3,505,143 B` (~3.51 MB)**, **0 third-party runtime deps**, **0 `node:` imports** (browser-safe).
  - `@mermaid-js/mermaid-base` (`308,649 B`) is **omitted** because direct plugin calls (`flowchart` and `sequence`) do not need it.
- **Deferred:** `stateDiagram` / `@mermaid-js/diagram-state` is deferred for a later release. Unsupported diagram types emit `NEG-MERMAID-001` with exact `file:line:column`.
- **PPTX invariants (verified in Windows PowerPoint `16.0` COM spike, PR #58):**
  - Emit nodes **before** connectors so arrowheads remain unclipped.
  - Flowchart edges use glued `<p:cxnSp>` (`straightConnector1` / `bentConnector3` with `<a:stCxn>`/`<a:endCxn>`). Vertical-first `bentConnector3` (`rot="5400000"`) uses exact local-axis flips (`flipH = y2 < y1; flipV = x2 > x1`).
  - `ellipse` nodes map 8-site connection indices (`top=0, left=2, bottom=4, right=6`); 4-site shapes (`rect`, `roundRect`, `diamond`) use `0,1,2,3`.
  - `diamond` nodes zero internal text insets (`lIns=rIns=tIns=bIns=0`) and give Persian text generous measurement headroom so words never break mid-word and arrows attach flush to diamond vertices.
- **Security:** `securityLevel: "strict"`, `htmlLabels: false`, `click` lines stripped before parse (preserving line numbers), and HTML tags stripped linearly when extracting plain-text labels.
