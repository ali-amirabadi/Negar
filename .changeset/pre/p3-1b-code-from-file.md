---
"@negar/core": minor
"@negar/lsp": patch
---

Add sandboxed code-from-file support (`{src=./file lines=10-30}`) reusing the deck-root `IncludeResolver` (`NEG-ASSET-001` on traversal/symlink escape, `NEG-CODE-001` on missing file or invalid/out-of-bounds ranges, `NEG-CODE-002` warning when inline body is overridden) plus LSP completions (`P3-1b`).
