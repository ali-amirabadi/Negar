# Plugin API (`P3-4.3`, `ADR-0004`)

## Purpose

Extends Negar with custom `::: directive` handlers and optional `transformIr` passes using pure `Deck IR` nodes so custom components automatically render across PPTX, HTML, and PDF.

## Security Model

- **Frontmatter and slide bodies cannot load or execute plugins.** Any `plugins:` field in YAML frontmatter is strictly ignored and emits a `NEG-PLUGIN-001` warning.
- **Explicit opt-in only:**
  - CLI: pass `--plugin <path>` (repeatable) directly on the command line.
  - VS Code: plugin loading is intentionally **not exposed yet** (unused `negar.trustedPlugins` removed for `v1.0`; deferred to Phase 4 with `machine` scope and interactive SHA256 approval UX). Auto-loading plugins from opened Markdown files is prohibited.
- **Sandboxed file reads:** plugins do not receive raw filesystem handles; `ctx.readDeckFile(relPath)` delegates strictly to `validateRelativePath` + `realpathSync` inside the deck root (`<= 1 MB`).
- **Trust notice:** local JavaScript plugins loaded explicitly via `--plugin` run as **user-trusted code** with the host process OS permissions until a future WASM sandbox is added (`ADR-0004`).

## Diagnostic Codes

| Code | Severity | Meaning |
|---|---|---|
| `NEG-PLUGIN-001` | warning | `.md` frontmatter tried to declare `plugins:`; ignored for security |
| `NEG-PLUGIN-002` | error | Plugin failed to load, missed `id`/`version`, or threw during execution |
| `NEG-PLUGIN-003` | error | Plugin returned invalid `Deck IR` (`SlideElementSchema` / `DeckIRSchema`) |
| `NEG-PLUGIN-004` | error | Duplicate plugin ID, invalid directive name, or built-in/plugin directive conflict |

## Usage

```bash
negar build slides.md --plugin ./examples/plugins/badge-plugin.mjs
```

```markdown
::: badge {tone=accent}
نکته‌ی کلیدی برای امتحان
:::
```

## Surface Parity & Limitations

- **PPTX, HTML, PDF:** plugins emit standard `Deck IR` nodes (`TextElement`, `ShapeElement`, etc.), so all three outputs support them identically.
- **LSP & VS Code:** live LSP/webview activation of arbitrary local JS modules is intentionally disabled for `v1.0` (the unused `negar.trustedPlugins` setting was removed so VS Code never presents a no-op setting). It will be reintroduced in Phase 4 alongside `scope: "machine"` and interactive SHA256 approval UX.

## How to Test

```bash
pnpm vitest run packages/core/src/plugin.test.ts packages/cli/src/plugin-cli.test.ts
```
