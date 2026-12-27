---
"@negar/core": minor
---

Parser review fixes: language-aware code comment lexer (multi-line strings/blocks, shell `${#x}`, C/Java `i--`/`#include`, Python `//`, unknown languages untouched), safe brace handling with typo warnings, deterministic diagnostic sorting, and IR animation field renamed from `direction` to `from`.
