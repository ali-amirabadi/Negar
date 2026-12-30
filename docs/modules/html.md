# Single-File Offline HTML Renderer (`@negar/html`)

## Purpose

Compiles a `DeckIR` into a completely offline, single-file HTML presentation preserving Unicode Directional Isolates (`LRI`/`RLI` + `PDI`, per ADR-0002) and reproducing `@negar/pptx` click/`with`/`after` animation timing and transitions. Zero `node:` imports (browser-safe).

## Public API

Exported from `packages/html/src/index.ts`:

- `renderHtml(deck, options?)`: synchronously emits a deterministic, self-contained HTML5 document string.
  - `options.codeFont`: overrides the CSS code font stack head (default: `theme.typography.codeFont`).
  - `options.tabSize`: tab-stop width for expanding `\t` in code blocks (default: `4`).
- `buildHtmlAnimationSchedule(steps)`: groups sorted `AnimationStep[]` into click groups with exact `autoStart`, `startOffsetMs`, and `durationMs` values matching `packages/pptx/src/timing.ts`.

## Usage

```ts
import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck } from "@negar/core";
import { renderHtml } from "@negar/html";

const ir = layoutDeck(applyBidiToDeck(parseDeck(markdown)), { theme, assets });
const html = renderHtml(ir);
```

## Design Notes

- **Completely offline:** inlines all CSS, runtime navigation script, JSON deck schedule/notes, and base64 `data:` image URIs (validated against `image/*` MIME types). Emits zero `<link>`, `<script src>`, or external `http(s)` asset requests.
- **Slide chrome & progress bar (`P2-3`):** renders `header`, `footer` (expanding `{{title}}`/`{{author}}`/`{{date}}`/`{{slide}}`/`{{total}}` with `digits` policy and BiDi isolates), base64 PNG/SVG `logo`, and bottom progress bar (`right: 0` growing right-to-left on RTL slides, `left: 0` on LTR slides), honoring title/`full-bleed` default hiding and per-slide overrides (`{chrome=false}`, `{no-chrome}`, `{header=false}`, `{chrome=true}`). When `slide.chrome.onDark` is set (`full-bleed`), chrome renders above the scrim in `#FAF7F2` / `#A78BFA`.
- **Extra layouts & internal links (`P2-4`):** emits `id="slide-N"` on every `<section class="negar-slide">`, renders `ellipse` (`border-radius: 50%`), `fillOpacity` (`rgba(...)`), element-level `fontSizePt`/`color`/`anchor`/`bold`/`italic`, inline `span.style.color`, and clickable internal slide links (`<a class="negar-slide-link" href="#slide-N" data-goto-slide="N-1">`) intercepted in the offline runtime and preserved as internal anchor links in Chromium PDF export.
- **ADR-0002 BiDi isolates:** unlike PPTX, HTML retains Unicode `LRI`/`RLI` + `PDI` isolates via `wrapHtmlIsolates` from `@negar/bidi` so mixed Persian/English prose, inline code, and Persian inline code comments render accurately.
- **PPTX animation parity (`src/schedule.ts`):**
  - `click` begins a new click group at `delayMs`.
  - `with` starts concurrently with the preceding effect at `prevStart + delayMs`.
  - `after` starts sequentially inside the same click group at `prevEnd + delayMs`.
  - An initial `with`/`after` animation sets `autoStart: true` on slide entry.
  - Directional `fade-*` renders as `float-*` CSS keyframes (matching PowerPoint Float In rather than plain Fade); plain `fade` renders opacity fade; `fly-*` enters from the mapped edge (`from` origin).
  - Bullet animations attach `data-anim-id` to individual `<li>` nodes; code block animations attach `data-anim-id` to `.negar-code-card` so code lines and Persian inline comments move together as one unit.
- **Security:** escapes HTML text/attributes, sanitizes hyperlinks with `sanitizeHref`, restricts embedded data URIs to `image/*`, escapes `<`, `>`, `&`, `U+2028`, and `U+2029` inside the JSON `<script type="application/json">` payload, and uses `CSS.escape` when querying animation targets.
- **RTL-aware navigation:** in RTL decks `ArrowLeft` advances and `ArrowRight` steps back; `Space`/`Enter`/`PageDown`/`Backspace`/`PageUp`/`Home`/`End`, `N` (notes drawer), and `F` (fullscreen) work offline.
- **Dependencies:** `@negar/core`, `@negar/bidi` (no third-party runtime dependencies). Root devDependency `playwright@1.66.1` (Apache-2.0) powers E2E verification.

## Limitations

- **Inline SVG Charts (`P3-2b`, `src/render-chart.ts`):** renders `bar`, `line`, and `pie` charts directly from `ChartElement` IR as offline, theme-matched inline `<svg>` with strict XML escaping, RTL-aware axis/legend direction, and zero external requests.
- **Static progress bar (`P2-3`):** `negar-progress-fill` widths are baked at compile time as `(i + 1) / totalSlides * 100%` (rebuilding updates them if slides change order).
- Webfont files (`Vazirmatn`, `Sora`, `JetBrains Mono`) are not yet base64-embedded in Phase 1; the CSS falls back cleanly to locally installed system fonts while keeping zero network requests.
- Phase 1 HTML renders Shiki token colors populated by `highlightDeckCode`; without calling `highlightDeckCode`, code lines fall back to the theme's foreground/comment colors.

## How to Test

```bash
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
pnpm test:e2e
```

Unit tests live in `packages/html/src/html.test.ts`, and `tests/e2e/html-e2e.ts` runs headless Chromium (Playwright) over `file://` verifying zero external requests, zero console/page errors, `LRI`/`PDI` isolates, zero horizontal overflow, code+comment grouping, and exact click/`with`/`after` timing.

## Phase 3 Stage 2 Complete Additions (`P3-2a`, `P3-2c`)

- **Inline SVG Mermaid diagrams (`src/render-diagram.ts`):** renders `flowchart` and `sequenceDiagram` offline with RTL/LTR label fidelity and XML escaping (zero external scripts/CDNs).
- **Inline SVG QR codes (`src/render-qr.ts`):** renders crisp offline vector QR `<path>` with quiet zone and caption.

## Phase 3 Stage 3 Additions (`P3-3`, Zero New Dependencies)

- **Magic Move FLIP (`src/render-html.ts`):** `data-transition="morph"` and `data-morph-id` animate matching elements across slides via Web Animations API (accounting for stage CSS `scale(...)`) while respecting `prefers-reduced-motion: reduce`.
- **Inline SVG Memory (`src/render-memory.ts`) & Algorithm (`src/render-algorithm.ts`):** offline inline SVGs matching PPTX RTL/LTR layouts, perimeter-clipped BFS arrowheads, strict XML escaping, and `data-anim-id="${el.id}:step:${sIdx}"` parity for Space/Arrow navigation and `--pdf-steps`.
