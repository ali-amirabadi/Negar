# Negar Example Decks

| File | Purpose |
|---|---|
| [mergesort-lecture.md](mergesort-lecture.md) | Complete Persian course lecture (title slide, two-column RTL mirroring, table, Java code with Persian inline comments and tabs, animations, speaker notes) |
| [stop2-sample.md](stop2-sample.md) | Phase 1 Stop #2 fixture (verified in Windows PowerPoint: zero Repair, all 4 slides correct) |
| [stop3-sample.md](stop3-sample.md) | Phase 1 Stop #3 animation/transition fixture (verified in Windows PowerPoint and used by Playwright HTML E2E tests) |

## Build Any Example

From the repository root after `pnpm install --frozen-lockfile && pnpm build`:

```bash
# Linux / macOS
node packages/cli/dist/cli.js build examples/mergesort-lecture.md --to pptx,html --out out/examples
```

```powershell
# Windows PowerShell
node packages/cli/dist/cli.js build "examples\mergesort-lecture.md" --to pptx,html --out "out\examples"
```
