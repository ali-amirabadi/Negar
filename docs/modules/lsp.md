# Language Server (`P2-7` — `@negar/lsp`)

## Purpose

Provides IDE-agnostic Language Server Protocol support for Negar Markdown decks: live diagnostics (`NEG-PARSE-*`, `NEG-LAYOUT-*`, `NEG-MATH-001`, `NEG-LINT-001`), context-aware completions, and quick fixes.

## Public API

- **`diagnoseDocument(text, uri, options?)`:** parses, applies BiDi + layout overflow checks, validates inline and display LaTeX via `latexToOmml`, and runs `fixArabicCharsOutsideProtected` (`NEG-LINT-001`) plus optional ZWNJ checks via `lintZwnjOutsideProtected` (`NEG-LINT-002`) — skipping code, math, frontmatter, and URLs.
- **`getCompletions(text, position, options?)`:** completes YAML frontmatter keys/values (dynamic `listThemes()`, `date: jalali`, `bibliography`, `citationStyle: ieee|apa`, `.bib` files), `{{...}}` template variables (`title`, `subtitle`, `author`, `date`, `slide`, `total`), `{...}` attribute keys/flags/values (including `layout=` values `comparison`, `full-bleed`, `quote`, `timeline`, `toc`, `quiz`, `transition=morph`, `morph=`), `:::` directive snippets (`columns`, `comparison`, `timeline`, `quiz`, `chart`, `qr`, `mermaid`, `diagram`, `memory`, `algorithm mergesort`, `algorithm bfs`, `only`, `notes`), sandboxed relative `.md` files inside `rootDir` for `@include`, and `@` BibTeX keys inside `[@...]` (linearly scanning the YAML frontmatter).
- **`getCodeActions(text, uri, diagnostics)`:** produces surgical `TextEdit` quick fixes for Arabic `ي`/`ى`/`ك` (`NEG-LINT-001`), a document-wide Arabic fix-all action outside protected spans, `Insert ZWNJ (half-space)` quick fixes (`NEG-LINT-002`), and typo fixes for misspelled `{...}` attributes (`NEG-PARSE-005`).
- **`negar-lsp` binary (`src/server.ts`):** debounced (120 ms) stdio/IPC LSP server built on `vscode-languageserver@11.0.2` (MIT) and `vscode-languageserver-textdocument@1.0.16` (MIT).

## Design Notes

- Core LSP intelligence lives in pure functions inside `src/features.ts` so it is directly unit-tested with zero IPC flakiness and reused cleanly by the VS Code extension (`P2-8`).
- `@include` completions enforce `isPathInsideRoot(realFull, realRoot)` and skip hidden folders, `node_modules`, and `out`.

## Limitations

- Single-file validation only (cross-file diagnostics across `@include` targets follow in Phase 3).
- ZWNJ lint (`NEG-LINT-002`) intentionally covers high-precision cases (`می`/`نمی` + verb, plural `ها` family, `تر`/`ترین`) without silent edits.

## How to Test

```bash
pnpm build
pnpm typecheck
pnpm test:coverage
```
