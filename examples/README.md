# Negar Example Decks

| File | Purpose |
|---|---|
| [mergesort-lecture.md](mergesort-lecture.md) | Complete Persian course lecture (title slide, two-column RTL mirroring, table, Java code with Persian inline comments and tabs, animations, speaker notes) |
| [stop2-sample.md](stop2-sample.md) | Phase 1 Stop #2 fixture (verified in Windows PowerPoint: zero Repair, all 4 slides correct) |
| [stop3-sample.md](stop3-sample.md) | Phase 1 Stop #3 animation/transition fixture (verified in Windows PowerPoint and used by Playwright HTML E2E tests) |
| [p2-1-math-sample.md](p2-1-math-sample.md) | Phase 2 LaTeX math fixture (native OMML display/inline, Persian `\text{...}`, currency `$` guard; used by PDF E2E tests) |
| [p2-1-table-math-sample.md](p2-1-table-math-sample.md) | Table cells containing native inline OMML formulas and plain currency text |
| [p2-1-table-anim-sample.md](p2-1-table-anim-sample.md) | GFM table `{anim=...}` and attribute warning sample |
| [p2-2-typography-sample.md](p2-2-typography-sample.md) | Guillemets (`<< >>` → `«»` in IR), Jalali dates, template variables (`{{...}}`), and ZWNJ lint sample |
| [p2-3-chrome-sample.md](p2-3-chrome-sample.md) | Slide Master/Layout chrome (`header`, `footer`, local PNG `logo`, native `slidenum`), RTL/LTR progress bar, and per-slide hide overrides |
| [p2-4-layouts-sample.md](p2-4-layouts-sample.md) | Extra layouts (`comparison`, `full-bleed` with local hero PNG, `quote`, horizontal/vertical `timeline`, linked 2-col `toc`) in RTL & `{dir=ltr}` |
| [ce-cpu-pipeline-sample.md](ce-cpu-pipeline-sample.md) | Real Computer Engineering lecture sample (CPU Pipeline & Hazards: `toc`, 5-stage `timeline`, OMML speedup/CPI formulas, ASM code with Persian inline comments, `comparison`, animated table, `quote`, `full-bleed`, speaker notes) |
| [ce-stage1-pipeline-sample.md](ce-stage1-pipeline-sample.md) | Phase 3 Stage 1 CE lecture sample (`{src=... lines=...}` loading `assets/pipeline-hazard.c`, `steps=` + Persian `callout=`, `::: quiz` click-to-reveal, `::: only slide/handout`) |
| [ce-stage2-data-refs-sample.md](ce-stage2-data-refs-sample.md) | Phase 3 Stage 2 CE lecture sample (zero-dep `::: chart` CSV `bar`/`line`/`pie` using `assets/cache-latency.csv` + BibTeX `[@key]` citations from `assets/ce-refs.bib` linked to auto-appended `مراجع` slide) |
| [ce-stage2-complete-sample.md](ce-stage2-complete-sample.md) | Phase 3 Stage 2 complete CE lecture sample (Mermaid `flowchart TD` + `sequenceDiagram` with glued connectors, CSV charts with embedded `.xlsx` workbooks, offline vector `::: qr`, and Persian sorted BibTeX multi-citations `[۱، ۲]`) |
| [ce-stage3-morph-memory-algo-sample.md](ce-stage3-morph-memory-algo-sample.md) | Phase 3 Stage 3 CE lecture sample (Magic Move `transition: morph` + `morph=<id>`, native editable `::: memory` Stack/Heap with glued pointers, `::: algorithm mergesort`, and `::: algorithm bfs`) |

## Build Any Example

From the repository root after `pnpm install --frozen-lockfile && pnpm build`:

```bash
# Linux / macOS
node packages/cli/dist/cli.js build examples/p2-4-layouts-sample.md --to pptx,html,pdf --out out/examples
```

```powershell
# Windows PowerShell
node packages/cli/dist/cli.js build "examples\p2-4-layouts-sample.md" --to pptx,html,pdf --out "out\examples"
```

## Academic Templates

Scaffold any built-in starter or Iranian academic template (`default`, `lecture`, `thesis-defense`, `paper-presentation`, `lab-report`):

```powershell
node packages/cli/dist/cli.js new --list
node packages/cli/dist/cli.js new "my-defense" --template thesis-defense
```
