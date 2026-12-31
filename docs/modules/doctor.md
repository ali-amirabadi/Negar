# Deck Doctor (`P3-4.2` — `negar doctor`)

## Purpose

Pure `Deck IR` quality analyzer auditing slide decks before presentation without mutating files.

## Checks & Diagnostic Codes

| Code | Severity | What It Checks |
|---|---|---|
| `NEG-DOCTOR-001` | warning | Box overflow, `> 6` content elements, `> 90` words, or `> 6` bullets per slide |
| `NEG-DOCTOR-002` | warning/error | Theme WCAG AA contrast (`checkThemeContrast`) and element-level color overrides (`< 4.5:1`) |
| `NEG-DOCTOR-003` | warning | Missing, empty, or generic image `alt` text (`image`, `img`, `photo`, `تصویر`, `عکس`, etc.) |
| `NEG-DOCTOR-004` | warning | Reading order mismatch (RTL right-to-left / LTR left-to-right row order and top-to-bottom flow) |
| `NEG-DOCTOR-005` | info | Slides estimated over 3 minutes (Persian `120 WPM`, English `140 WPM`, code `1.6 s/line`, math `12 s`, diagrams/memory/algo `30 s`, notes `130 WPM`) |

## Usage

```bash
negar doctor slides.md
negar doctor slides.md --json
negar doctor slides.md --theme ./custom.yaml --mode handout
```

Also available inside VS Code as **`Negar: Run Deck Doctor`** (`negar.doctor`).

## Surface Parity & Limitations

- **CLI & VS Code**: full audit report (`negar doctor` with `--json` support, and `Negar: Run Deck Doctor` output channel).
- **PPTX / HTML / PDF**: `doctor` is a read-only pre-flight analyzer and does not emit slide elements itself.
- **LSP**: real-time editing diagnostics continue to run via `lintDeck` (syntax, theme, image path); `analyzeDeckHealth` is intentionally invoked on demand via CLI or VS Code command so heavy talk-time/layout warnings do not clutter the Problems panel while typing.

## How to Test

```bash
pnpm vitest run packages/core/src/doctor.test.ts packages/cli/src/doctor-cli.test.ts
```
