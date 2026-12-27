<p align="center">
  <img src="Logo/GitHub-Banner.jpeg" alt="Negar — Persian-first Markdown presentation compiler" width="100%">
</p>

# Negar

**Persian-first Markdown presentation compiler: write plain text, ship editable slides.**

> **Status:** Phase 1 complete on `develop` (awaiting owner review before merging to `main` or publishing).
> The name **Negar** is provisional; npm and marketplace availability will be finalized before the first publish.

## Why Negar?

Building technical Persian presentations is painful: mixing Persian, English, code, and math breaks layout and punctuation; manually configuring PowerPoint animations wastes time; and binary slide decks are hard to version in Git.

Negar differentiates on three pillars combined:

1. **Persian-first from the ground up** — proper RTL/BiDi handling for mixed prose, technical expressions (like `std::vector<int>` and `O(n log n)`), digits, punctuation, and Vazirmatn typography.
2. **Native, editable PPTX with real animations** — not flattened screenshots, so instructors and students can still make last-minute edits in PowerPoint.
3. **Educational automation** — single-file offline HTML and editable PPTX generated from one `Deck IR`.

## Quick Start (Build Your First Presentation)

### Prerequisites

- **Node.js** `>= 24.0.0`
- **pnpm** `>= 10.0.0` (repo pins `pnpm@12.31.0`)
- **Git**

### 1. Clone and Build

**Windows PowerShell:**

```powershell
git clone --branch develop https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
```

**Linux / macOS:**

```bash
git clone --branch develop https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm install --frozen-lockfile
pnpm build
```

### 2. Compile an Example Deck (PPTX + Offline HTML)

**Windows PowerShell:**

```powershell
node packages/cli/dist/cli.js build "examples\mergesort-lecture.md" --to pptx,html --out "out\demo"
```

**Linux / macOS:**

```bash
node packages/cli/dist/cli.js build examples/mergesort-lecture.md --to pptx,html --out out/demo
```

This writes:

- `out/demo/mergesort-lecture.pptx` — editable OOXML PowerPoint deck with RTL BiDi runs, native transitions, Float In/Fade/Fly/Appear animations, bullet paragraph builds, and grouped code + Persian inline comments.
- `out/demo/mergesort-lecture.html` — completely offline single-file HTML deck with Unicode directional isolates (`LRI`/`RLI`+`PDI`), RTL-aware keyboard navigation (`ArrowLeft` = next), speaker notes (`N`), and PPTX-parity `click`/`with`/`after` timing.

### 3. Build Your Own Presentation

```powershell
# Scaffold a starter lecture deck (paths with spaces/Persian letters must be quoted)
node packages/cli/dist/cli.js new "my lecture" --template lecture

# Lint and optionally normalize Arabic Yeh/Kaf in prose only (never alters code/math/URLs)
node packages/cli/dist/cli.js lint "my lecture\slides.md"
node packages/cli/dist/cli.js lint "my lecture\slides.md" --fix

# Build with light or dark theme (negar-light | negar-dark)
node packages/cli/dist/cli.js build "my lecture\slides.md" --to pptx,html --theme negar-dark --out "out\lecture"

# Rebuild automatically on save
node packages/cli/dist/cli.js watch "my lecture\slides.md" --to pptx,html --out "out\lecture"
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
.md -> Parser -> AST -> Resolve -> Deck IR -> Layout -+-> PPTX (OOXML)
                                                      +-> HTML (offline single-file) -> PDF / PNG
                                                      +-> Handout / Video (later)
```

`core`, `bidi`, `pptx`, `html`, and `themes` are browser-safe (`types: []`, zero `node:` imports; file access is injected). Only `@negar/cli` uses Node.js filesystem APIs with `realpathSync` sandboxing.

### Phase 1 Packages & Docs

| Package | Purpose | Module Doc |
|---|---|---|
| `@negar/core` | `Deck IR` v1, Zod v4 theme schema, parser, layout/overflow | [core-ir.md](docs/modules/core-ir.md), [core-parser.md](docs/modules/core-parser.md), [core-layout.md](docs/modules/core-layout.md) |
| `@negar/bidi` | BiDi segmentation, HTML isolates, digit/char normalization | [bidi.md](docs/modules/bidi.md) |
| `@negar/pptx` | Direct OOXML writer (`fflate`), Shiki, animations, validator | [pptx.md](docs/modules/pptx.md) |
| `@negar/html` | Single-file offline HTML renderer + PPTX-parity schedule | [html.md](docs/modules/html.md) |
| `@negar/themes` | `negar-light` and `negar-dark` themes matching `BRAND.md` | [themes.md](docs/modules/themes.md) |
| `@negar/cli` | `negar build`, `watch`, `lint [--fix]`, `new` | [cli.md](docs/modules/cli.md) |

## Current Known Limitations (Phase 1)

- PPTX code blocks explicitly specify `Courier New` (`0.6001` advance ratio across ASCII and 31/31 Persian glyphs in Windows `hmtx`) until `JetBrains Mono` embedding is verified on a clean PC without local fonts.
- Font embedding (`Vazirmatn` / `JetBrains Mono`) remains disabled pending clean-machine verification of `spike-font-embed.pptx`.
- LaTeX math rendering, PDF export, VS Code extension, and custom YAML/JSON themes are scheduled for Phase 2.

## Roadmap

| Phase | Target | Focus |
|---|---|---|
| Step 0 | Repository setup | Governance docs, CI hygiene, `main`/`develop` workflow |
| Phase 0 | Feasibility (`spikes/`) | Persian/BiDi, highlighted code, `p:timing` animations, font embedding spike, OOXML validator, ADR-0001/0002 |
| Phase 1 | `v0.1` | Core IR, parser, `bidi`, layout/overflow, PPTX, entrance animations, offline HTML, light/dark themes, CLI (**complete on `develop`**) |
| Phase 2 | `v0.5` | VS Code extension, LSP, PDF export, LaTeX math, university templates, extra layouts, SVG brand assets |
| Phase 3 | `v1.0` | Plugin API, code steps/callouts, Magic Move, Mermaid, CSV charts, QR, BibTeX, algorithms, memory diagrams, Agent Skill |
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

Typography: **Vazirmatn** (Persian & UI), **Sora** (Latin brand name), **JetBrains Mono** (code — `Courier New` fallback in Phase 1 PPTX). The JPEGs in `Logo/` are references only; vector SVG assets are scheduled before Phase 2.

## Documentation

- Examples: [examples/README.md](examples/README.md)
- Product specification: [docs/SPEC.md](docs/SPEC.md)
- Implementation order & stack: [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md)
- Visual identity: [BRAND.md](BRAND.md)
- Git workflow & commits: [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md)
- CI/CD & release checklist: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- Project memory: [docs/MEMORY.md](docs/MEMORY.md)

## Contributing & Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a PR.
- Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Ali Amirabadizadeh. Third-party fonts, icons, and dependencies are checked and shipped with their own licenses.
