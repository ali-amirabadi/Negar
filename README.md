<p align="center">
  <img src="Logo/GitHub-Banner.jpeg" alt="Negar — Persian-first Markdown presentation compiler" width="100%">
</p>

# Negar

**Persian-first Markdown presentation compiler: write plain text, ship editable slides.**

> **Status:** Early repository setup (Step 0). No compiler code or packages have been published yet.
> The name **Negar** is provisional; npm and marketplace availability will be finalized before the first publish.

## Why Negar?

Building technical Persian presentations is painful: mixing Persian, English, code, and math breaks layout and punctuation; manually configuring PowerPoint animations wastes time; and binary slide decks are hard to version in Git.

Negar differentiates on three pillars combined:

1. **Persian-first from the ground up** — proper RTL/BiDi handling for mixed prose, technical expressions (like `std::vector<int>` and `O(n log n)`), digits, punctuation, and Vazirmatn typography.
2. **Native, editable PPTX with real animations** — not flattened screenshots, so instructors and students can still make last-minute edits in PowerPoint.
3. **Educational automation** — step-by-step code, algorithms, memory diagrams, charts, citations, and single-file offline HTML all generated from one `Deck IR`.

## Planned Architecture

```text
.md -> Parser -> AST -> Resolve -> Deck IR -> Layout -+-> PPTX (OOXML)
                                                      +-> HTML (offline single-file) -> PDF / PNG
                                                      +-> Handout / Video (later)
```

`core`, `bidi`, and `pptx` are designed to run in both Node.js and browsers (no direct `node:` imports; file access is injected).

## Roadmap

| Phase | Target | Focus |
|---|---|---|
| Step 0 | Repository setup | Governance docs, CI hygiene, `main`/`develop` workflow |
| Phase 0 | Feasibility (`spikes/`) | Persian/BiDi, highlighted code, `p:timing` animations, time-boxed font embedding test, OOXML validator, ADR-0001 |
| Phase 1 | `v0.1` | Core IR, parser, `bidi`, layout/overflow, PPTX, entrance animations, offline HTML, light/dark themes, CLI |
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

Typography: **Vazirmatn** (Persian & UI), **Sora** (Latin brand name), **JetBrains Mono** (code). The JPEGs in `Logo/` are references only; vector SVG assets are scheduled before Phase 2.

## Documentation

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
