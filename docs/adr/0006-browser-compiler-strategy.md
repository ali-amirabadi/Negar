# ADR-0006: Browser Compiler & Web Worker Strategy

- **Status:** Proposed (spike verified — awaiting owner sign-off on M1 stack & Shiki subset)
- **Date:** 2026-12-31
- **Deciders:** Repository owner (`@ali-amirabadi`)

## Context

Phase 4 (`M1`) introduces a **100% client-side, zero-server offline Web Editor & PWA** (`02-editor`, `04-templates`) plus Presenter view (`03-presenter`) and mobile-friendly editing (`06-mobile`). All compilation (`parseDeck` → `applyBidiToDeck` → `layoutDeck` → `highlightDeckCode` → `renderHtml` / `renderPptxWithDiagnostics` / `validateOoxmlBuffer` / `analyzeDeckHealth`) must run inside the user's browser — ideally inside a **Web Worker** so typing stays responsive — with zero external network requests.

To avoid guessing, we ran a real feasibility spike (`spikes/src/run-browser-spike.mjs`) bundling the built workspace packages with `esbuild` (`platform: "browser"`, `format: "esm"`, `minify: true`) and executing them inside headless Chromium **Web Workers** with all external HTTP(S) requests aborted.

## Spike Fixture

A 7-slide Persian deck covering:
- Mixed RTL/BiDi prose (`std::vector<int>`, `C++`, `--plugin`, `$O(n \log n)$`), Jalali date, `{{slide}}/{{total}}`, `progressBar`, `transition=morph`
- Virtual `@include ./part.md`, local PNG image asset, CSV `::: chart bar`, BibTeX `bibliography: ./refs.bib` + `[@cormen2022]`
- Display LaTeX math, Shiki-highlighted `cpp` block with Persian inline comment
- Native Mermaid `flowchart TD` and `sequenceDiagram`
- Offline vector `::: qr`, `::: memory`, `::: algorithm mergesort`, `::: algorithm bfs`, and `::: quiz`

## Measured Results

### 1. Bundle Sizes & `node:` Builtin Audit

| Variant | OK | Chunks | Raw Size | Gzip Size | `node:` Imports | Warnings |
|---|---|---:|---:|---:|---:|---:|
| Full (`shiki` default, code-splitting) | Yes | 430 | `12.60 MB` | `2.51 MB` | `0` | `0` |
| Full (`shiki` default, single file) | Yes | 1 | `12.57 MB` | `2.34 MB` | `0` | `0` |
| No Shiki (core + bidi + themes + html + pptx + Mermaid + QR + temml + fflate + unified/remark + yaml + zod) | Yes | 1 | `1.80 MB` | `0.53 MB` | `0` | `0` |
| `shiki/core` + JS regex engine + 2 themes + 10 CS langs (`cpp`, `c`, `java`, `python`, `typescript`, `bash`, `json`, `yaml`, `sql`, `asm`) | Yes | 1 | `1.45 MB` | `0.18 MB` | `0` | `0` |

Bundled SIL OFL `.woff2` fonts in `assets/fonts/`: `277,048 B` (`270.6 KB`) total across 8 files (`Vazirmatn` 4 weights `203.9 KB`, `JetBrains Mono` 2 weights `43.0 KB`, `Sora` 2 weights `30.1 KB`).

*(Note: attempting to stub `@mermaid-js/*` with fake exports failed esbuild linking because internal imports expect exact named exports; the full bundle including Mermaid compiled cleanly with zero warnings, and `no-shiki` total including Mermaid is already only `0.53 MB` gzipped.)*

### 2. Dependency Findings

1. **Filesystem & Node builtins (`PASS`):** zero `node:` imports anywhere across `@negar/core`, `@negar/bidi`, `@negar/themes`, `@negar/html`, or `@negar/pptx`. `@include`, images, CSV, and `.bib` work identically via injected in-memory `IncludeResolver` and `ResolvedAsset[]`.
   - *Gap for M1:* `resolveDeckTheme` currently lives in `@negar/cli` (`node:fs`) and needs a browser-safe helper for custom YAML/JSON themes inside the virtual workspace.
   - *Gap for M1:* `{src=... lines=...}` requires wiring the virtual workspace file map (IndexedDB + user-picked files).
   - *Gap for M1:* browser PDF cannot spawn Playwright/Edge; it uses `@media print` + `window.print()` via a sandboxed iframe.
2. **`decode-named-character-reference@1.3.0` (`BLOCKER — Solved`):** transitive dependency of `remark-parse` → `micromark`. Under `platform: "browser"`, its `package.json` `"browser"` export condition selects `index.dom.js`, which calls `document.createElement("i")` at module top level and **crashes Web Workers** with `Uncaught ReferenceError: document is not defined`.
   - *Fix:* alias `decode-named-character-reference` to its pure-JS `index.js` map (or resolve with `"worker"` export condition) in the browser build. Zero new dependencies and zero runtime DOM usage.
3. **`shiki@4.8.2` (`SIZE RISK — Solved`):** default `await import("shiki")` pulls all 200+ grammars and Oniguruma WASM (`12.60 MB` raw / `2.51 MB` gzip / `430` chunks). Using `shiki/core` + `createJavaScriptRegexEngine()` with `github-dark`/`github-light` and 10 core CS languages cuts Shiki to `1.45 MB` raw / `180.1 KB` gzip with **zero WASM**.
4. **Mermaid v13 (`PASS`):** `@mermaid-js/core`, `@mermaid-js/diagram-flowchart`, and `@mermaid-js/diagram-sequence` run cleanly inside a Web Worker with zero `document`/`window` access, emitting both native OOXML shapes/connectors and inline SVGs.
5. **Fonts (`ACTION REQUIRED`):** Chromium's `document.fonts.check()` spec returns `true` when no `@font-face` rule exists for a family, so it cannot reliably detect missing local OS fonts. The Web Editor/PWA must serve the bundled `270.6 KB` SIL OFL `.woff2` files locally via `@font-face` and precache them in the Service Worker. PPTX output keeps explicit `Courier New` (`0.6001` `hmtx`) until clean-machine font embedding is verified.

### 3. Real Chromium Web Worker Execution & Byte-for-Byte PPTX Parity

Executed offline in headless Chromium (`Blocked external URLs: []`, `Page errors: []`):

| Run | Node PPTX Bytes / SHA256 | Chromium Worker PPTX Bytes / SHA256 | Exact Match | Worker Time | `validateOoxmlBuffer` |
|---|---|---|---:|---:|---|
| Without Shiki | `32,613 B` / `9b0a218d…a34d96` | `32,613 B` / `9b0a218d…a34d96` | **Yes** | `108.1 ms` | `ok: true` (0 errors, 0 warnings) |
| With Shiki (`cpp`, 11 tokens) | `32,670 B` / `9159cfe5…a8f7ad` | `32,670 B` / `9159cfe5…a8f7ad` | **Yes** | `225.4 ms` (cold) | `ok: true` (0 errors, 0 warnings) |

Stage timings (cold Shiki Worker run): `parse 31.5 ms`, `layout 2.3 ms`, `doctor 0.5 ms`, `shiki 138.7 ms`, `html 5.1 ms`, `pptx 15.9 ms`, `validate 31.4 ms`, `total 225.4 ms`. All HTML outputs confirmed `LRI` (`U+2066`), MathML `<math>`, Mermaid SVG, QR SVG, chart SVG, memory SVG, and algorithm SVG present.

## Decision

1. **Run the entire Negar compiler inside a dedicated ES-module Web Worker**, keeping the main UI thread responsive and completely free of compilation work.
2. **Alias `decode-named-character-reference` to its pure-JS `index.js`** in the browser bundler config and guard this invariant with a CI Web Worker E2E test.
3. **Adopt `shiki/core` + `createJavaScriptRegexEngine()`** with `github-dark`/`github-light` and 10 initial CS grammars (expected combined worker bundle `~0.71 MB` gzipped + `270.6 KB` bundled `.woff2` fonts = **under `1 MB` total offline payload**), verifying token/PPTX parity with Node CLI in `M1`.
4. **Inject an IndexedDB-backed virtual filesystem** (`IncludeResolver` + `ResolvedAsset[]` + browser-safe custom theme resolver) with strict `validateRelativePath` checks and zero `node:` imports.
5. **Use `@media print` / `window.print()` via a sandboxed iframe** for client-side PDF export (documenting browser Print dialog controls honestly).
6. **Keep PPTX generation identical across CLI and Web** by reusing `@negar/pptx` unchanged and running a CI parity test comparing Node vs Web Worker `.pptx` outputs.
7. **Reuse `esbuild` with lightweight TypeScript modules (or React + Vite only if approved by owner in M1)** to avoid unapproved dependencies.

## Consequences

- Zero server infrastructure required; Web Editor can be hosted statically on GitHub Pages and run fully offline as a PWA.
- First-load payload stays compact (~`0.71 MB` gzipped JS + `0.27 MB` fonts instead of `2.51 MB` gzipped / `430` chunks).
- `shiki/core` JS regex engine parity vs Node Oniguruma WASM must be verified explicitly in M1 tests; unsupported extra languages fall back cleanly to unhighlighted code (or optional lazy grammar chunks later).
- Browser PDF export relies on the user's browser Print-to-PDF engine rather than headless Chromium CLI.
