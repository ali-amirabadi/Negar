# @negar/core

## 0.1.0

### Minor Changes

- a450382: Add browser-safe layout engine (`layoutDeck`) and overflow detection (`NEG-LAYOUT-001`/`NEG-LAYOUT-002`) with RTL two-column mirroring, 4-column tab stops, and Persian-aware code width estimation (P1-5).
- adca75d: Parser review fixes: language-aware code comment lexer (multi-line strings/blocks, shell `${#x}`, C/Java `i--`/`#include`, Python `//`, unknown languages untouched), safe brace handling with typo warnings, deterministic diagnostic sorting, and IR animation field renamed from `direction` to `from`.
- 99b14a0: Add browser-safe Markdown deck parser (frontmatter, fence-aware `---` slide splitting, `{attrs}`, `:::`/`+++` blocks, code-comment splitting, URL/HTML sanitization, and sandboxed `@include`) (P1-3).

### Patch Changes

- 0fcd165: Add browser-safe `@negar/bidi` package (P1-4) migrated and hardened from the Phase 0 BiDi spike (`O(n)` bracket/quote pairing, direction detection, HTML-only isolates, digits, IR-only Persian normalization, 1,500 `fast-check` runs). Also fix `@negar/core` parser dropping non-HTML generic type parameters (`std::vector<int>`) as inline HTML and shrink recursive `ListElement` declaration output.
- 524f880: Add browser-safe `DeckIR` v1 types, `Diagnostic` format, and Zod v4-validated `ThemeTokens` schema (P1-2).
- 7bad4d0: Implement P1-7 entrance animations and slide transitions in `@negar/pptx` (`appear`, `fade`, directional `fade-*` mapped to Float In `presetID="42"`, `fly`, paragraph-by-paragraph bullet builds via `<p:pRg>` + `<p:bldP build="p"/>`, outer `<p:grpSp>` code+comment group animation without `<p:bldP>` on groups, `click`/`with`/`after` beat sequencing with `delayMs`/`durationMs`, and stricter validator checks). Also add optional `delay=` attribute support in `@negar/core`.
