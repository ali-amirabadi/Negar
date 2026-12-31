# VS Code Extension (`P2-8` — `negar-vscode` v0.11.0)

## Purpose

Provides the Negar VS Code extension with **live offline preview** (scaling, Persian counter, Shiki highlighting, cursor sync, P2-2 guillemets/Jalali date/variables, P2-3 header/footer/local PNG or SVG logo/RTL progress bar, P2-4 `comparison`/`full-bleed`/`quote`/`timeline`/`toc` with clickable internal TOC links, and built-in Export menu), **live diagnostics/completions/quick fixes (`@negar/lsp`, including ZWNJ `NEG-LINT-002`, `{{...}}`/`date: jalali`, `header`/`footer`/`logo`/`progressBar`/`no-chrome`, and P2-4 layout/directive completions)**, and **export (PPTX, HTML, PDF)**.

## Commands & Menus

- Editor title icon (`16x16` light/dark SVG derived from `assets/brand/negar-logo-16.svg`, tooltip only): `Negar: Open Live Preview` (`negar.openPreview`).
- Right-click **`Negar`** submenu (Editor on Markdown + Explorer on `.md` files): `Open Live Preview`, `Export to PowerPoint`, `Export to HTML`, `Export to PDF`.
- Preview bottom bar **`Export ▾`** menu (`PPTX`, `HTML`, `PDF`) with inline status/error toast and notification actions (`Open File`, `Reveal in Folder`).
- Explicit normalization command: `Negar: Fix Arabic Yeh/Kaf Characters` (`negar.lintFix`).
- Template scaffolding command (`P2-5`): `Negar: New Deck from Template` (`negar.newFromTemplate`) — QuickPick over `listTemplates()` from `@negar/themes`, opens the generated `slides.md`, refuses to overwrite existing files.
- Handout PDF command (`P3-1d`): `Negar: Export Handout PDF` (`negar.exportHandoutPdf`) — exports `*-handout.pdf` using `--mode handout` (`::: only handout`).
- Deck health analyzer command (`P3-4.2`): `Negar: Run Deck Doctor` (`negar.doctor`) — audits overflow/crowding, WCAG AA contrast, image `alt` text, RTL/LTR reading order, and estimated talk time into the reusable `Negar Doctor` output channel.
- Custom data-only themes (`P3-4.1`): `theme: ./uni.yaml` (or `.json`) works seamlessly in live preview, LSP diagnostics, and exports (strictly sandboxed inside deck root).
- Plugins (`ADR-0004`): VS Code plugin loading is deferred to Phase 4 (unused `negar.trustedPlugins` removed for `v1.0` to avoid a no-op setting; will return with `scope: "machine"` and interactive SHA256 approval UX). Frontmatter `plugins:` is always ignored (`NEG-PLUGIN-001`).

## Packaging & Security

- Bundled with `esbuild@0.28.2` (MIT) into `dist/extension.cjs` (Shiki bundled for CLI-parity syntax highlighting, cached singleton highlighter) and `dist/server.cjs`. Only `vscode` and `playwright` remain external.
- PDF export inside an installed `.vsix` (zero repository `node_modules`) uses Playwright when present and otherwise falls back to system-installed Microsoft Edge / Google Chrome / Chromium with `--host-resolver-rules=MAP * ~NOTFOUND` and external-URL pre-checks (`NEG-PDF-002`). If none exist, `NEG-PDF-001` prints clear install instructions.
- Webview enforces strict CSP (`default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-<random>'; font-src data:`), `localResourceRoots: []`, and HTML-escapes all error messages.
- Live preview tracks editor cursor position (`getSlideIndexAtLine` reusing `splitSlides`) and preserves slide index across edits.
- **Independent versioning:** `negar-vscode` remains on its own version track (`0.11.0`, ignored by Changesets via `.changeset/config.json`) while core/compiler packages release at `0.2.0`, preserving continuity with local `.vsix` preview builds (`0.1.0`–`0.11.0`).
- Marketplace metadata (`homepage`, `bugs`, `keywords`, `galleryBanner`, `icon`) is configured in `packages/vscode/package.json` while keeping `private: true` until the owner approves publishing.
- Packaged locally as `out/negar-0.11.0.vsix` (gitignored — never committed). **Not published to the VS Code Marketplace.**

## How to Test

```bash
pnpm build
pnpm typecheck
pnpm test:coverage
pnpm test:e2e
```
