# Core Parser (`@negar/core` parser)

## Purpose

Parses Negar Markdown presentations (`.md`) into a browser-safe, source-mapped `ParsedDeck` ready for `bidi` (P1-4) and layout (P1-5). Handles YAML frontmatter, fence-aware `---` slide splitting (avoiding the Setext heading trap), `{attrs}` annotations, custom `:::`/`+++` blocks, inline comment splitting for code blocks, URL/HTML safety, and sandboxed `@include` expansion.

## Public API

Exported from `packages/core/src/index.ts`:

- `parseDeck(source, options?)`: compiles a deck string into `{ metadata, slides, diagnostics }`.
  - `options.file`: originating logical filename (default `"deck.md"`).
  - `options.includeResolver`: optional injected `IncludeResolver` (`{ resolveCanonical, readText }`) for safe `@include` expansion without `node:` imports.
  - `options.maxIncludeDepth`: max nesting depth for `@include` (default `10`).
- `extractFrontmatter(lines)`, `defaultMetadata()`, `parseTransitionString(value)`: frontmatter extraction and validation using `yaml` (`schema: "core"`, `uniqueKeys: true`, `maxAliasCount: 10`).
- `expandIncludes(lines, entryFile, options?)`: recursive sandboxed include expansion preserving originating `file` and 1-based `line`.
- `splitSlides(lines, fallbackFile)` and `parseDirectiveBlocks(lines)`: fence-aware slide splitter and custom `:::`/`+++` block parser.
- `stripTrailingAttrs(input)` and `parseAttrs(rawAttrs, location)`: trailing `{...}` attribute parser ignoring inline code spans.
- `buildCodeLines(code, language)`: splits code blocks into `CodeLine[]` and extracts trailing/full-line comments (`//`, `#`, `--`) with `hasPersian` and `startCharIndex`.
- `validateRelativePath(specifier, fromFile?)`, `isSafeCanonicalPath(canonicalPath)`, `sanitizeHref(rawHref)`: pure path and URL security validators.
- `toSourceLines(input, file)`, `mapMdastLocation(chunk, position, fallbackFile)`, `matchFenceOpen`, `isFenceClose`, `isSlideSeparator`.

## Diagnostic Codes

| Code | Severity | Meaning |
|---|---|---|
| `NEG-PARSE-001` | error | Unclosed or invalid YAML frontmatter (or non-mapping root) |
| `NEG-PARSE-002` | error | Invalid frontmatter field value (`lang`, `dir`, `digits`, `aspectRatio`, `transition`, `theme`) |
| `NEG-PARSE-003` | error | Unclosed fenced code block |
| `NEG-PARSE-004` | error | Unclosed `:::` directive, stray `:::`, or stray `+++` |
| `NEG-PARSE-005` | error | Invalid `{attrs}` syntax or unsupported attribute value |
| `NEG-PARSE-006` | error | Invalid `::: columns` ratios or section-count mismatch |
| `NEG-PARSE-007` | warning | Future-phase directive (`algorithm`, `memory`, `diagram`, `qr`) or unknown directive |
| `NEG-CHART-001` | error | Invalid `::: chart` config, malformed CSV, missing column/file, non-numeric `y:` value, or negative `pie` value |
| `NEG-CHART-002` | warning | Unknown `::: chart` option or extra `y:` columns ignored on a `pie` chart |
| `NEG-BIB-001` | error | Missing/malformed `.bib` file, missing citation key, missing resolver, or `[@key]` used without `bibliography:` |
| `NEG-BIB-002` | warning | Duplicate BibTeX entry key (later entry kept) |
| `NEG-PARSE-008` | warning | Raw HTML or unsafe URL (`javascript:`, `data:`, `vbscript:`, protocol-relative `//`) blocked |
| `NEG-INCLUDE-001` | error | Unsafe `@include` path (traversal `..`, absolute, drive, UNC, URL scheme, null byte) |
| `NEG-INCLUDE-002` | error | Canonical path escaped deck root (possible symlink escape) |
| `NEG-INCLUDE-003` | error | Circular `@include` cycle |
| `NEG-INCLUDE-004` | error | `@include` nesting depth exceeded |
| `NEG-INCLUDE-005` | error | Missing include resolver or unreadable/missing file |
| `NEG-INCLUDE-006` | error | `@include` missing path argument |

## Usage

```ts
import { parseDeck, validateRelativePath } from "@negar/core";

const deck = parseDeck(markdown, {
  file: "lecture.md",
  includeResolver: {
    resolveCanonical(specifier, fromFile) {
      const checked = validateRelativePath(specifier, fromFile);
      return checked.ok ? checked.normalized : null;
    },
    readText(canonicalPath) {
      return files.get(canonicalPath) ?? null;
    },
  },
});
```

## Design Notes

- **Source-line mapping:** Every line is wrapped as `{ text, line, file }` before preprocessing. When `@include` expands a file or `splitSlides` splits on `---`, every line keeps its exact originating `file` and 1-based `line`. `remark` mdast positions are mapped back via `mapMdastLocation`.
- **Setext heading trap solved:** `splitSlides` splits on `---` *before* running `remark`, while respecting CommonMark backtick/tilde code fences and directive nesting depth. Blank lines around separators are trimmed so `slide.location` points to the first content line.
- **Custom `:::` / `+++` block parser:** Implemented directly rather than via `remark-directive` so `::: columns 60/40`, `::: comparison`, `::: timeline`, and `+++` work cleanly and nested code fences containing `:::`/`+++` do not break blocks. Pure single-`blockquote` slides auto-infer `layout: "quote"`.
- **Full-bleed image security (`P2-4`):** Slides with `layout=full-bleed` validate image sources with `validateRelativePath` during parsing (blocking `http:`, `https:`, `data:`, `file:`, drive/UNC/absolute paths, and `..` traversal with `NEG-ASSET-001`), marking safe local images `fit: "cover"`. Defense-in-depth checks also run in `@negar/cli` (`fs-sandbox.ts` + SVG `NEG-ASSET-002` warning for PPTX).
- **Animation presets:** `{anim=...}` suffixes express the **direction of motion**, while `DeckIR` stores the entry origin edge in `from`: `fade-up`/`fade-down`/`fade-left`/`fade-right` map to `effect: "fade"` with `from: "bottom" | "top" | "right" | "left"` (note: **P1-7** maps directional `fade-*` to PowerPoint **Float In**, never plain Fade); `fly`/`fly-up`/`fly-down`/`fly-left`/`fly-right` map to `effect: "fly"` with matching `from`. Invalid `after=` and `duration=` values are reported even if `anim=` is invalid.
- **Safe brace handling:** trailing `{...}` blocks are stripped only when recognized as valid Negar attributes (`.class`, known keys/flags). Braces inside inline code, math (`$...$` / `$$...$$`), and literal prose sets such as `{1, 2, 3}` stay untouched with zero diagnostics. Misspelled attribute-like braces (e.g. `{anmi=fade click}`, `{transtion=fade}`, `{clik}`) preserve the text and emit a `NEG-PARSE-005` warning with the closest keyword.
- **Language-aware code comments:** `buildCodeLines` uses explicit syntax tables per fence language family (`c-like`, `js/ts/go`, `css`, `python`, `shell`, `hash`, `sql`, `haskell`, `lua`). It avoids false splits on `i--`/`--i` (C/Java), `#include` (C), `//` floor division (Python), `${#x}`/`$#` (shell), URLs, single/multi-line strings (JS template literals, Python triple quotes, SQL `''`), and multi-line block comments (`/* ... */`, `{- ... -}`). Unknown or empty fence languages are never comment-split.
- **Deterministic diagnostics:** `parseDeck` sorts `diagnostics` by `(file, line, column, code, message)`.
- **Security defense in depth:** `@include` paths are validated both inside `@negar/core` (pure POSIX rules, zero `node:` imports) and via the host resolver's `resolveCanonical` (for OS symlink resolution). Raw HTML and unsafe URL schemes are never passed through.
- **Dependencies:** `unified@11.0.5` (MIT), `remark-parse@11.0.0` (MIT), `remark-gfm@4.0.1` (MIT), `yaml@2.9.1` (ISC), `@types/mdast@4.0.4` (MIT, dev). All browser-safe.

## Limitations

- Multi-line block comments (`/* ... */`, `{- ... -}`) are tracked across lines as `commentKind: "block"` tokens and do not emit trailing Method 3 comment boxes (while a real trailing line comment after `*/` on the same line is still extracted).
- `parseDeck` is synchronous; CLI/Node hosts inject a synchronous `IncludeResolver` (or pre-read files). An async helper can be added if needed for web/VS Code hosts.
- BiDi run segmentation and IR-only Persian character normalization (`ی`/`ک`) are handled in **P1-4** (`@negar/bidi`), not in the parser.
- Syntax highlighting tokens (Shiki) are populated in **P1-6**; in P1-3, `CodeLine.tokens` contains plain code/comment splits.
- Future directives (`::: algorithm`, `::: memory`, `::: diagram`, `::: qr`) emit `NEG-PARSE-007` warnings and are skipped until their stage is approved.
- **Stage 2 CSV Charts (`P3-2b`):** zero-dep RFC 4180 parser (`src/parser/csv.ts`) with linear numeric validation (supports Persian/Arabic-Indic digits, UTF-8 BOM, quoted commas/newlines, `""` escapes). Sandboxed `data:` paths block traversal/symlinks with `NEG-ASSET-001`.
- **Stage 2 BibTeX (`P3-2d`):** zero-dep linear `.bib` parser (`src/parser/bibtex.ts`) supporting `@article`/`@book`/`@inproceedings`/`@incollection`/`@techreport`/`@phdthesis`/`@mastersthesis`/`@misc`, `@string` macros, nested braces, basic LaTeX escapes, and Persian UTF-8. Frontmatter `bibliography:` (sandboxed) + `citationStyle: ieee|apa` resolves `[@key]` / `[@k1; @k2]` (skipping code/math/href) into `#slide-N` links pointing to an auto-appended `مراجع` / `References` slide.

## How to Test

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
pnpm check:licenses
```

`packages/core/src/parser/parser.test.ts` covers Persian course decks, Setext traps, code fences, CRLF handling, frontmatter errors, `{attrs}` presets and edge cases, `:::`/`+++` errors, nested `@include` line mapping, traversal/drive/UNC/symlink/cycle/depth security checks, XSS URL/HTML blocking, and Python/SQL/JS inline comments.

## Phase 3 Stage 2 Complete Additions (`P3-2a`, `P3-2b`, `P3-2c`)

- **Mermaid (`flowchart` & `sequenceDiagram`, `ADR-0005` Accepted):** modular DOM-free `@mermaid-js/core@13.0.0`, `@mermaid-js/diagram-flowchart@13.0.0`, and `@mermaid-js/diagram-sequence@13.0.0` (peer `@mermaid-js/shared@13.0.0`; MIT, 0 third-party deps, no `mermaid-base`, `stateDiagram` deferred). Parses ```` ```mermaid ```` fences and `::: mermaid`/`::: diagram` blocks into `DiagramElement` IR; unsupported diagram types emit `NEG-DIAG-001` with `file:line`.
- **Offline vector QR (`::: qr`):** powered by exact `lean-qr@2.7.4` (MIT, 0 deps, 0 `node:` imports) producing `QrElement` IR (`size` 21–177, `rows`, `errorCorrection`). Verified independently via exact `devDependency` `jsqr@1.4.0` (Apache-2.0, 0 deps) across short, Persian UTF-8 (`V6-H`), and 142-char long URL (`> V6`) payloads.
- **Persian sorted multi-citations:** IEEE/APA multi-citations (`[@k2; @k1]`) sort numerically/alphabetically and use Persian separator `، ` in RTL Persian decks (`[۱، ۲]`).

## Phase 3 Stage 3 Additions (`P3-3`, Zero New Dependencies)

- **Magic Move (`transition: morph` + `morph=<id>`):** frontmatter `transition: morph` or slide heading `{transition=morph}` defaults to `800 ms`; `morph=<id>` validates `/^[A-Za-z][A-Za-z0-9_-]{0,40}$/` (`NEG-PARSE-005`) and attaches to headings, text, code, images, and shapes.
- **`::: memory` (`src/parser/memory.ts`):** strict YAML+Zod schema (`title`, `stack: ["name = value" | "name = ptr:<heapId>"]`, `heap: [{ id, label, cells, highlight }]`) with dangling pointer validation (`NEG-MEMORY-001`) and zero code execution.
- **`::: algorithm mergesort` and `::: algorithm bfs` (`src/parser/algorithm.ts`):** deterministic step state generators (2–12 numbers / 2–12 graph nodes, max 24 steps, `NEG-ALGO-001`) registering click `appear` animations `${algoEl.id}:step:${sIdx}` with zero code execution.
