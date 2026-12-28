# Command-Line Compiler (`@negar/cli`)

## Purpose

Provides the `negar` CLI connecting `@negar/core`, `@negar/bidi`, `@negar/themes`, `@negar/pptx`, and `@negar/html` with sandboxed OS file access for `@include` and local images, Arabic `ي`/`ك` lint/fix, starter deck scaffolding, and watch mode.

## Public API / Commands

Binary (`packages/cli/dist/cli.js`):

- `negar build <input.md> [--to pptx,html,pdf] [--out <dir>] [--theme <id>] [--mode slide|handout] [--pdf-steps] [--no-highlight]` (`--mode handout` filters `::: only handout` blocks and appends `-handout` to output stems)
- `negar watch <input.md> [--to pptx,html,pdf] [--out <dir>] [--theme <id>] [--mode slide|handout] [--pdf-steps] [--no-highlight]`
- `negar lint <input.md> [--fix] [--theme <id>]`
- `negar new [dir] [--template default|lecture|thesis-defense|paper-presentation|lab-report] [--list]` (fails explicitly on unknown template IDs; `--list` prints all templates from `@negar/themes` without creating files)
- `negar verify <file.pptx> [--out <dir>] [--timeout <ms>] [--width <px>] [--no-com] [--force-com] [--json]` — local OOXML + Windows PowerPoint COM verifier (see [verify.md](verify.md))

Programmatic exports (`packages/cli/src/index.ts`): `buildDeck`, `lintDeck`, `scaffoldNewDeck`, `verifyPptx`, `fixArabicCharsOutsideProtected`, `createOsIncludeResolver`, `collectLocalImageAssets`, `isPathInsideRoot`, `parseFormatsFlag`, `formatDiagnostic`.

## Usage

```bash
# Windows PowerShell (paths with spaces or Persian characters must be quoted)
node packages/cli/dist/cli.js build "C:\ارائه نمونه\اسلاید درس.md" --to pptx,html --out "C:\خروجی نهایی"

# Check and optionally fix Arabic Yeh/Kaf in Persian prose only
node packages/cli/dist/cli.js lint slides.md --fix

# Scaffold a new Persian lecture deck
node packages/cli/dist/cli.js new "my lecture" --template lecture
```

## Design Notes

- **Security sandboxing (`src/fs-sandbox.ts`):** both `@include` files and local images are validated with `validateRelativePath` and resolved via `realpathSync`, verifying `isPathInsideRoot` to block path traversal and escaping symlinks/junctions. Only PNG, JPEG, GIF, and WebP images are embedded.
- **Unicode & Windows paths:** all file paths use UTF-8 Node APIs with canonical POSIX relative paths passed back into `@negar/core`. Tests explicitly verify Windows paths containing both spaces and Persian letters via both API calls and a compiled `cli.js` subprocess.
- **Non-destructive lint (`src/lint-fix.ts`):** linear `O(n)` scanner skips YAML frontmatter, fenced code blocks, inline code, inline/display math (`$...$`/`$$...$$`), markdown link destinations, and bare `http(s)` URLs. `.md` files are modified **only** when `--fix` is explicitly passed.
- **Dependencies:** `@negar/core`, `@negar/bidi`, `@negar/pptx`, `@negar/html`, `@negar/themes`, `commander@15.1.0` (MIT).

## Limitations

- `watch` watches the entry deck's directory non-recursively; nested `@include` subdirectory edits require re-running `build` or editing the entry file.
- `pnpm link` / npm global publishing is deferred until the owner approves releasing `@negar/cli` and confirming the package name.

## How to Test

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm test:coverage
```

`packages/cli/src/cli.test.ts` tests Persian+spaced Windows paths (including `@include`, local PNG, and subprocess invocation), path traversal + escaping symlink/junction blocking, `lint`/`--fix` protection rules, `new` overwrite protection, invalid flags/themes, and a 30-slide build under 3 seconds.
