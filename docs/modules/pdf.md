# PDF Export (`P2-6` — `@negar/cli`, `@negar/html`)

## Purpose

Exports any Negar presentation to a **vector, strictly offline PDF** by printing the single-file `@negar/html` output through Playwright Chromium — supporting Persian RTL text, native MathML (`temml`), embedded base64 images, and optional step-by-step animation pages (`--pdf-steps`).

## Public API & CLI Usage

- **CLI:**
  ```bash
  negar build deck.md --to pdf -o out
  negar build deck.md --to pptx,html,pdf -o out
  negar build deck.md --to pdf --pdf-steps -o out
  ```
- **Programmatic (`@negar/cli`):**
  - `exportPdfFromHtml(html, options)`: loads HTML with `page.setContent`, aborts any non-`data:`/`about:` request (`NEG-PDF-002`), optionally clones each `.negar-slide` per animation click group (`steps: true` + `body.negar-pdf-step-mode`), and returns `{ ok: true, bytes, pageCount }` or `{ ok: false, diagnostic }` (`NEG-PDF-001` if Playwright/Chromium is unavailable).
  - `buildDeck(inputPath, { formats: ["pdf"], pdfSteps, pdfExporter })`: accepts an injectable `pdfExporter` for unit tests and writes atomically only when zero errors occur across all stages.

## Design Notes

- `@negar/html` embeds a compact `@media print` block matching exact slide pixel dimensions (`@page { size: Wpx Hpx; margin: 0 }`), disabling animations/transitions during printing, hiding viewer controls/notes, showing all elements by default, and keeping `[data-anim-state="hidden"]` elements hidden only when `body.negar-pdf-step-mode` is active.
- Reuses root `playwright@1.66.1` (Apache-2.0) declared as an **optional** peer dependency of `@negar/cli` — zero new npm packages added.
- When Playwright or its Chromium binary is unavailable (for example, inside an installed standalone `.vsix`), `exportPdfFromHtml` falls back to system-installed Microsoft Edge, Google Chrome, or Chromium via `execFile` with `--headless=new`, `--host-resolver-rules=MAP * ~NOTFOUND`, and an external-URL pre-check (`NEG-PDF-002`). If neither is available, `NEG-PDF-001` instructs the user to install Chrome/Edge or Playwright Chromium.
- Strictly offline: `page.route("**/*")` (Playwright) and `--host-resolver-rules` + `findExternalResourceUrls` (system browser) block external `http:`/`https:` requests and fail with `NEG-PDF-002`.

## Limitations

- Requires either Microsoft Edge, Google Chrome, Chromium, or Playwright Chromium (`npx playwright install chromium`).
- Visual font rendering in PDF depends on locally installed fonts (`Vazirmatn`, `Sora`, `Courier New`) until local `@font-face` bundling lands in a later task.
- In step mode, `autoStart` (`after`/`with`) groups on slide load appear on the first page of that slide, matching HTML runtime behavior.

## How to Test

```bash
pnpm build
pnpm test:coverage
pnpm test:e2e
```
