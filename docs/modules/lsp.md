# Language Server (`P2-7` — `@negar/lsp`)

## Purpose

Provides IDE-agnostic Language Server Protocol support for Negar Markdown decks: live diagnostics (`NEG-PARSE-*`, `NEG-LAYOUT-*`, `NEG-MATH-001`, `NEG-LINT-001`), context-aware completions, and quick fixes.

## Public API

- **`diagnoseDocument(text, uri, options?)`:** parses, applies BiDi + layout overflow checks, validates inline and display LaTeX via `latexToOmml`, and runs `fixArabicCharsOutsideProtected` (skipping code, math, frontmatter, and URLs).
- **`getCompletions(text, position, options?)`:** completes YAML frontmatter keys/values (dynamic `listThemes()`), `{...}` attribute keys/flags/values, `:::` directive snippets, and sandboxed relative `.md` files inside `rootDir` for `@include`.
- **`getCodeActions(text, uri, diagnostics)`:** produces surgical `TextEdit` quick fixes for Arabic `ي`/`ى`/`ك` (`NEG-LINT-001`), a document-wide fix-all action outside protected spans, and typo fixes for misspelled `{...}` attributes (`NEG-PARSE-005`).
- **`negar-lsp` binary (`src/server.ts`):** debounced (120 ms) stdio/IPC LSP server built on `vscode-languageserver@11.0.2` (MIT) and `vscode-languageserver-textdocument@1.0.16` (MIT).

## Design Notes

- Core LSP intelligence lives in pure functions inside `src/features.ts` so it is directly unit-tested with zero IPC flakiness and reused cleanly by the VS Code extension (`P2-8`).
- `@include` completions enforce `isPathInsideRoot(realFull, realRoot)` and skip hidden folders, `node_modules`, and `out`.

## Limitations

- Single-file validation only (cross-file diagnostics across `@include` targets follow in Phase 3).
- `negar-lsp` currently checks syntax, layout, OMML math, and Arabic Yeh/Kaf; ZWNJ hints arrive with `P2-2`.

## How to Test

```bash
pnpm build
pnpm typecheck
pnpm test:coverage
```
