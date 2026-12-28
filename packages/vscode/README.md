# Negar for VS Code (Preview)

**Persian-first Markdown presentation compiler inside VS Code** — write plain Markdown and export editable PowerPoint decks (`.pptx`), offline single-file HTML, and vector PDF.

> Local preview package (`v0.6.0`). Not yet published to the VS Code Marketplace or Open VSX.

## Features

- **Live offline preview** (`Negar: Open Live Preview` or editor title icon): responsive scaling, Persian slide counter, Shiki syntax highlighting matching the CLI, cursor-to-slide sync, and built-in **`Export ▾`** menu (`PPTX`, `HTML`, `PDF`).
- **Right-click `Negar` submenu** in both Markdown editors and Explorer (`.md` files).
- **Live diagnostics, completions, and quick fixes (`@negar/lsp`)**:
  - Parse/layout overflow warnings (`NEG-PARSE-*`, `NEG-LAYOUT-*`), LaTeX/OMML math validation (`NEG-MATH-001`), Arabic Yeh/Kaf quick fixes (`NEG-LINT-001`), and opt-in ZWNJ suggestions (`NEG-LINT-002`).
  - Autocomplete for frontmatter (`theme`, `date: jalali`, `header`, `footer`, `logo`, `progressBar`), `{{...}}` template variables, `{...}` attributes (`anim=`, `dir=`, `layout=`, `transition=`, `chrome=`, `no-chrome`), `:::` directives (`columns`, `comparison`, `timeline`, `notes`), and sandboxed local `@include` / `logo` paths.
- **Iranian academic template pack** (`Negar: New Deck from Template`): scaffold `default`, `lecture`, `thesis-defense`, `paper-presentation`, or `lab-report` safely (never overwrites existing `slides.md`).
- **Phase 2 layouts & typography**: LaTeX math (native editable OMML in PPTX, `temml` MathML in HTML/PDF), guillemets (`<< >>` → `«»` in IR), Jalali dates, template variables, Slide Master chrome (`slideLayout2.xml`), RTL progress bar, `comparison`, `full-bleed` (safe local images + readability scrim), `quote`, `timeline`, and linked `toc` (`#slide-N`).
- **Standalone offline PDF export**: uses Playwright Chromium when available, or falls back to system-installed Microsoft Edge / Google Chrome / Chromium with external requests blocked (`NEG-PDF-002`). If no browser is available, `NEG-PDF-001` provides installation instructions.
- **Explicit normalization** (`Negar: Fix Arabic Yeh/Kaf Characters`): modifies prose only and leaves frontmatter, code, math, and URLs untouched.

## Security & Privacy

- Preview Webview runs with a strict offline CSP (`default-src 'none'`), nonce-guarded scripts, and zero network requests.
- `@include`, `logo`, and `full-bleed` image paths are sandboxed inside the deck root directory.
- No telemetry is collected and code inside slides is never executed.

## Known Limitations

- In PPTX, the bottom progress bar fill is a static shape baked at compile time; manual slide reordering inside PowerPoint requires rebuilding (whereas `{{slide}}` uses a native dynamic `slidenum` field).
- SVG logos and SVG `full-bleed` backgrounds work in HTML/PDF/Preview, while PowerPoint needs a local PNG/JPEG (`NEG-ASSET-002` warning emitted on PPTX export).
- Font embedding (`Vazirmatn` / `JetBrains Mono`) remains disabled pending clean-machine verification.

## License

[MIT](LICENSE) © 2026 Ali Amirabadizadeh. See [Negar](https://github.com/ali-amirabadi/Negar) for full documentation.
