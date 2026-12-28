# Phase 0 Feasibility Spikes

Throwaway scripts validating the highest-risk technical assumptions before Phase 1 product code begins. Everything here is isolated from the future monorepo.

## Requirements

- Node.js `>=22.18` (native TypeScript type stripping; verified on Node `v24.22.1`)
- pnpm (`pnpm.cmd` on Windows when PowerShell execution policy is unset)

## Dependencies (all MIT / Apache-2.0)

| Package | Version | License | Purpose |
|---|---|---|---|
| `pptxgenjs` | `4.0.1` | MIT | Approach A baseline generator |
| `fflate` | `0.8.4` | MIT | Browser-safe ZIP read/write for post-processing and Approach B direct OOXML writer |
| `shiki` | `4.8.2` | MIT | TextMate-based code tokenization matching future HTML/PPTX rendering |
| `fast-xml-parser` | `5.12.2` | MIT | Cross-platform OOXML well-formedness and structural validation |
| `temml` | `0.14.1` | MIT | Phase 0 math spike |
| `@mermaid-js/core` | `13.0.0` | MIT | Phase 3 Stage 2 DOM-free Mermaid core + layered layout |
| `@mermaid-js/mermaid-base` | `13.0.0` | MIT | Phase 3 Stage 2 modular Mermaid API base |
| `@mermaid-js/diagram-flowchart` | `13.0.0` | MIT | Phase 3 Stage 2 flowchart plugin (peer: `shared`) |
| `@mermaid-js/diagram-sequence` | `13.0.0` | MIT | Phase 3 Stage 2 sequence plugin (peer: `shared`) |
| `typescript` | `7.1.2` | Apache-2.0 | Strict static type checking |
| `@types/node` | `24.10.0` | MIT | Node.js types for CLI runner scripts |

No `tsx`/`esbuild` postinstall scripts are required because Node runs `.ts` natively with `erasableSyntaxOnly`.

## Usage (Windows PowerShell)

```powershell
cd spikes
pnpm.cmd install --frozen-lockfile
pnpm.cmd typecheck
pnpm.cmd spike:pptxgenjs
pnpm.cmd spike:direct
pnpm.cmd spike:fonts
pnpm.cmd spike:bidi
pnpm.cmd spike:bidi-algo
pnpm.cmd spike:bidi-verified
pnpm.cmd spike:mermaid
pnpm.cmd test:bidi
pnpm.cmd test:validator
pnpm.cmd validate
```

Generated `.pptx` files are written to `spikes/out/` (gitignored) and must be opened and verified manually in **Windows desktop PowerPoint** (primary target; PowerPoint Web is secondary).
