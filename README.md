<p align="center">
  <img src="Logo/GitHub-Banner.jpeg" alt="Negar — Persian-first Markdown presentation compiler" width="100%">
</p>

# Negar

**Persian-first Markdown presentation compiler: write plain text, ship editable slides.**

> **Status:** `v1.0.0-rc.1` release candidate prepared on `release/1.0.0-rc.1` (`v0.2.0` is the latest published GitHub Release; **not yet published to npm, VS Code Marketplace, or Open VSX**; docs site **not deployed**).
> Core/compiler packages are versioned at `1.0.0-rc.1` (prerelease); `negar-vscode` tracks its own independent preview version at **`0.11.2`**.
> The name **Negar** is provisional; npm and marketplace availability will be finalized before the first publish.

## Why Negar?

Building technical Persian presentations is painful: mixing Persian, English, code, and math breaks layout and punctuation; manually configuring PowerPoint animations wastes time; and binary slide decks are hard to version in Git.

Negar differentiates on three pillars combined:

1. **Persian-first from the ground up** — proper RTL/BiDi handling for mixed prose, technical expressions (`std::vector<int>`, `O(n log n)`), digits, guillemets (`«»`), Jalali dates, ZWNJ lint, and Vazirmatn typography.
2. **Native, editable PPTX with real animations & formulas** — not flattened screenshots: editable OOXML text/shapes, native OMML math (including Persian `\text{...}`), Slide Master chrome (`slideLayout2.xml`), native `slidenum`, and internal slide hyperlinks.
3. **One `Deck IR`, every output** — editable PPTX, offline single-file HTML, vector PDF (with optional `--pdf-steps`), `@negar/lsp`, and a VS Code extension generated from a single canonical IR.

## Quick Start (Build Your First Presentation)

### Prerequisites

- **Node.js** `>= 24.0.0`
- **pnpm** `>= 10.0.0` (repo pins `pnpm@12.31.0`)
- **Git**
- Optional for PDF export: **Playwright Chromium** or system-installed **Microsoft Edge / Google Chrome / Chromium**

### 1. Clone and Build

**Windows PowerShell:**

```powershell
git clone https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
```

**Linux / macOS:**

```bash
git clone https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm install --frozen-lockfile
pnpm build
```

### 2. Compile an Example Deck (PPTX + Offline HTML + PDF)

**Windows PowerShell:**

```powershell
node packages/cli/dist/cli.js build "examples\p2-4-layouts-sample.md" --to pptx,html,pdf --out "out\demo"
```

**Linux / macOS:**

```bash
node packages/cli/dist/cli.js build examples/p2-4-layouts-sample.md --to pptx,html,pdf --out out/demo
```

This writes:

- `out/demo/p2-4-layouts-sample.pptx` — editable OOXML PowerPoint deck with RTL BiDi runs, native transitions, animations, OMML formulas, Slide Master chrome, cover-cropped local images, ellipse timeline nodes, and clickable internal TOC links.
- `out/demo/p2-4-layouts-sample.html` — completely offline single-file HTML deck with Unicode directional isolates (`LRI`/`RLI`+`PDI`), `temml` MathML, RTL-aware navigation (`ArrowLeft` = next), speaker notes (`N`), clickable TOC links, and PPTX-parity `click`/`with`/`after` timing.
- `out/demo/p2-4-layouts-sample.pdf` — offline vector PDF with clickable internal TOC links (add `--pdf-steps` for one page per animation click step).

### 3. Scaffold Academic Templates, Lint & Watch

```powershell
# List built-in starter & Iranian academic templates
node packages/cli/dist/cli.js new --list

# Scaffold: default | lecture | thesis-defense | paper-presentation | lab-report
node packages/cli/dist/cli.js new "my-defense" --template thesis-defense

# Lint (Arabic Yeh/Kaf + non-destructive ZWNJ suggestions) and explicit --fix (prose only)
node packages/cli/dist/cli.js lint "my-defense\slides.md"
node packages/cli/dist/cli.js lint "my-defense\slides.md" --fix

# Build with light or dark theme (negar-light | negar-dark) or step-by-step PDF
node packages/cli/dist/cli.js build "my-defense\slides.md" --to pptx,html,pdf --theme negar-dark --out "out\defense"
node packages/cli/dist/cli.js build "examples\p2-1-math-sample.md" --to pdf --pdf-steps --out "out\steps"

# Rebuild automatically on save
node packages/cli/dist/cli.js watch "my-defense\slides.md" --to pptx,html --out "out\defense"
```

> **Windows note:** Always wrap paths containing spaces or Persian characters in double quotes. When referencing local images whose path contains spaces in Markdown, wrap the path in angle brackets: `![diagram](<./my images/fig 1.png>)`.

### 4. Verify Locally

```bash
pnpm lint
pnpm build
pnpm typecheck
pnpm test:coverage
pnpm test:e2e       # requires Playwright Chromium (pnpm exec playwright install chromium)
pnpm check:licenses
```

## Architecture

```text
.md -> Parser -> AST -> Resolve -> Deck IR -> Layout -+-> PPTX (OOXML + OMML)
                                                      +-> HTML (offline single-file + MathML) -> PDF
                                                      +-> LSP / VS Code live preview
```

`core`, `bidi`, `pptx`, `html`, and `themes` are browser-safe (`types: []`, zero `node:` imports; file access is injected). Only `@negar/cli`, `@negar/lsp`, and `negar-vscode` use Node.js APIs with `realpathSync` sandboxing.

### Packages & Module Docs (Phase 1 & Phase 2)

| Package | Purpose | Module Doc |
|---|---|---|
| `@negar/core` | `Deck IR` v1, Zod v4 theme schema, parser, layouts (`comparison`, `full-bleed`, `quote`, `timeline`, `toc`), overflow | [core-ir.md](docs/modules/core-ir.md), [core-parser.md](docs/modules/core-parser.md), [core-layout.md](docs/modules/core-layout.md) |
| `@negar/bidi` | BiDi segmentation, HTML isolates, digit/guillemet normalization, Jalali dates, template variables | [bidi.md](docs/modules/bidi.md) |
| `@negar/pptx` | Direct OOXML writer (`fflate`), Shiki, native OMML math, Slide Master chrome, animations, validator | [pptx.md](docs/modules/pptx.md), [math.md](docs/modules/math.md) |
| `@negar/html` | Single-file offline HTML renderer, `temml` MathML, PPTX-parity schedule, interactive TOC | [html.md](docs/modules/html.md) |
| `@negar/themes` | `negar-light`/`negar-dark` themes + 5 starter/Iranian academic templates | [themes.md](docs/modules/themes.md) |
| `@negar/cli` | `negar build` (PPTX/HTML/PDF/`--pdf-steps`), `watch`, `lint [--fix]`, `new [--template/--list]` | [cli.md](docs/modules/cli.md), [pdf.md](docs/modules/pdf.md) |
| `@negar/lsp` | Live diagnostics, completions, and quick fixes (`NEG-PARSE-*`, `NEG-LAYOUT-*`, `NEG-MATH-001`, `NEG-LINT-001/002`) | [lsp.md](docs/modules/lsp.md) |
| `negar-vscode` | Live offline preview, Shiki, cursor sync, `Export ▾`, `New Deck from Template`, standalone PDF fallback | [vscode.md](docs/modules/vscode.md) |

## Current Known Limitations

- **Still unverified in desktop PowerPoint:** click-step playback for code `steps`/`callout` and `::: quiz` reveals, and full manual editability of all generated shapes. (Morph smoothness, `mergesort`/`bfs` click steps, `Memory` pointer arrow movement, `--plugin` BiDi display, `negar-0.11.2.vsix` install, and offline site have been manually verified by the owner.)
- **Code contrast on `negar-light` in `v0.2.0` (fixed in `v1.0.0-rc.1`):** `v0.2.0` selected Shiki `github-light` on `negar-light`'s dark `#1E1B4B` code background (`1.09:1`–`3.49:1` contrast). Fixed via luminance-based theme selection and WCAG AA (`>= 4.5:1`) token enforcement (PR #47).
- **Static PPTX progress bar (`P2-3`):** unlike `{{slide}}` (native `<a:fld type="slidenum">`), `ProgressBarFill` is a static `<p:sp>` rectangle baked at compile time; manual slide reordering/insertion/deletion in PowerPoint requires rebuilding from Markdown.
- **SVG logos & SVG full-bleed backgrounds:** supported in HTML/PDF/Preview; PowerPoint requires a local PNG/JPEG (`NEG-ASSET-002` warning emitted on PPTX export).
- **Code font & font embedding:** PPTX code blocks explicitly specify `Courier New` (`0.6001` advance ratio across ASCII and 31/31 Persian glyphs in Windows `hmtx`). Font embedding (`Vazirmatn` / `JetBrains Mono`) remains disabled pending clean-machine verification of `spike-font-embed.pptx`.
- **Plugin trust model ([ADR-0004](docs/adr/0004-plugin-api-strategy.md)):** local JS plugins passed explicitly via CLI `--plugin <path>` run as user-trusted code with OS permissions until a future WASM sandbox is introduced; VS Code plugin activation is deferred to Phase 4.
- **Single-file LSP & non-recursive watch:** `negar watch` monitors only the entry directory.

## Roadmap

| Phase | Target | Focus |
|---|---|---|
| Step 0 | Repository setup | Governance docs, CI hygiene, `main`/`develop` workflow |
| Phase 0 | Feasibility (`spikes/`) | Persian/BiDi, highlighted code, `p:timing` animations, font embedding spike, OOXML validator, ADR-0001/0002 |
| Phase 1 | `v0.1.0` | Core IR, parser, `bidi`, layout/overflow, PPTX, animations, offline HTML, light/dark themes, CLI (**released on GitHub**) |
| Phase 2 | `v0.2.0` (source) | SVG brand assets, ADR-0003, OMML/MathML LaTeX math, guillemets/Jalali/vars/ZWNJ lint, Slide Master chrome & progress bar, extra layouts & linked TOC, Iranian academic templates, PDF export, LSP, VS Code extension (**released on GitHub**) |
| Phase 3 | `v1.0.0-rc.1` | Code steps/callouts, code-from-file, `::: quiz`, `only slide/handout`, Mermaid, CSV charts, QR, BibTeX, Morph/Memory/Algorithms, custom themes, `negar doctor`, opt-in Plugin API, Agent Skill, offline docs site (**pre-release; code/quiz steps & full shape editability unverified**) |
| Phase 4–5 | `v1.5`–`v2.0` | Web/PWA, MCP server, presenter view, desktop, JetBrains, mobile (after CLI/VS Code adoption) |

## Brand Colors

| Role | Color | Hex |
|---|---|---|
| Ink (text & dark brand background) | Ink | `#1E1B4B` |
| Primary | Violet | `#6D4AFF` |
| Secondary | Turquoise | `#14B8A6` |
| Accent (sparingly) | Saffron | `#F5A524` |
| Light canvas | Paper | `#FAF7F2` |
| Dark canvas | Night | `#0F0E1A` |

Typography: **Vazirmatn** (Persian & UI), **Sora** (Latin brand name), **JetBrains Mono** (code — `Courier New` fallback in PPTX). Vector brand SVGs live in `assets/brand/`.

## Documentation

- Examples: [examples/README.md](examples/README.md)
- Product specification: [docs/SPEC.md](docs/SPEC.md)
- Implementation order & stack: [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md)
- Architecture decisions: [ADR-0001](docs/adr/0001-pptx-generation-strategy.md), [ADR-0002](docs/adr/0002-pptx-bidi-strategy.md), [ADR-0003](docs/adr/0003-math-rendering-strategy.md), [ADR-0004](docs/adr/0004-plugin-api-strategy.md), [ADR-0005](docs/adr/0005-mermaid-rendering-strategy.md)
- Visual identity: [BRAND.md](BRAND.md)
- Git workflow & commits: [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md)
- CI/CD & release checklist: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- Project memory: [docs/MEMORY.md](docs/MEMORY.md)

## Contributing & Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a PR.
- Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Ali Amirabadizadeh. Third-party fonts, icons, and dependencies are checked and shipped with their own licenses.
