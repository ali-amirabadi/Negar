# VS Code Extension (`P2-8` — `negar-vscode`)

## Purpose

Provides a lean first version of the Negar VS Code extension focused on the three core workflows: **live offline preview**, **live diagnostics/completions/quick fixes (`@negar/lsp`)**, and **export (PPTX, HTML, PDF)**.

## Commands

- `Negar: Open Live Preview` (`negar.openPreview`) — side-by-side CSP-hardened offline Webview preview updating on edit (150 ms debounce).
- `Negar: Export PPTX` (`negar.exportPptx`) — exports editable PPTX with native OMML math via `@negar/cli`.
- `Negar: Export Offline HTML` (`negar.exportHtml`) — exports self-contained offline HTML.
- `Negar: Export PDF` (`negar.exportPdf`) — exports vector offline PDF (requires Playwright Chromium installed).
- `Negar: Fix Arabic Yeh/Kaf Characters` (`negar.lintFix`) — explicit Arabic `ي`/`ك` normalization outside code, math, frontmatter, and URLs.

## Packaging & Security

- Bundled with `esbuild@0.28.2` (MIT) into two compact CommonJS entry points (`dist/extension.cjs` and `dist/server.cjs`) with `vscode`, `playwright`, and `shiki` externalized.
- `packages/pptx/src/highlight.ts` dynamically imports `shiki` only when highlighting is enabled, so lean `noHighlight: true` extension builds never load or bundle Shiki WASM grammars.
- Webview enforces strict CSP (`default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-<random>'`), `localResourceRoots: []`, and HTML-escapes all error messages.
- Icon `media/icon.png` (`128x128`) is rasterized directly from the owner-approved `assets/brand/negar-logo-square.svg`.
- Packaged locally as `out/negar-0.1.0.vsix` (gitignored). **Not published to the VS Code Marketplace.**

## Limitations

- Lean v1 preview/export runs with `noHighlight: true` (no bundled Shiki grammar WASM); use the CLI for Shiki-highlighted decks until Phase 2 polish/Phase 3.
- Live preview does not yet preserve the currently viewed slide index across edits.
- `.vsix` runtime testing in a clean VS Code profile awaits owner/tester verification at Phase 2 Stop #3.

## How to Test

```bash
pnpm build
pnpm typecheck
pnpm test:coverage
```
