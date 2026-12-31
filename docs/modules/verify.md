# Local PPTX Verifier (`negar verify` — Phase 3 Stage 0)

## Purpose

Provides local structural + Windows PowerPoint COM verification for generated `.pptx` decks:

1. Runs `validateOoxmlBuffer` from `@negar/pptx` (cross-platform, zero COM needed).
2. On Windows, opens a **temporary copy** read-only (`WithWindow = msoFalse`) in installed Microsoft PowerPoint via COM, detects open/export errors, and exports each slide to PNG for visual inspection.
3. Enforces a hard timeout and strict open-file safety so existing user PowerPoint presentations are never closed, saved, or killed.
4. Always labels `animations` and `editability` as **`unverified`** because COM `Open` + `Slide.Export` does not play slideshow animations or verify manual editing.

## Command & API

```powershell
# Full local verification (OOXML + Windows PowerPoint COM + PNG export)
node packages/cli/dist/cli.js verify "out\deck.pptx" --out "out\verify" --timeout 60000 --width 1280

# Machine-readable JSON report
node packages/cli/dist/cli.js verify "out\deck.pptx" --out "out\verify" --json

# Cross-platform OOXML check only (skips PowerPoint COM)
node packages/cli/dist/cli.js verify "out\deck.pptx" --no-com
```

Programmatic exports from `@negar/cli`: `verifyPptx`, `buildPowerPointVerifyScript`, `encodePowerShellCommand`, `parseVerifyScriptOutput`, and result/option types.

## Safety & Isolation Design

- **Temp copy:** copies the target `.pptx` into `os.tmpdir()/negar-verify-*/input.pptx` and removes it in `finally`, never locking or modifying the original file.
- **No script injection / no ExecutionPolicy changes:** executes a static PowerShell script via `-NoProfile -NonInteractive -EncodedCommand <utf16le-base64>`, passing all caller paths and numeric arguments through environment variables (native UTF-16LE on Windows, safe for spaces and Persian characters).
- **Pre-existing PowerPoint protection:**
  - Snapshots running `POWERPNT` PIDs before launching COM.
  - Restores `$app.DisplayAlerts` if PowerPoint was already running.
  - Closes only the presentation object returned by our `Open()` call.
  - Calls `$app.Quit()` **only** when PowerPoint was not already running **and** `$app.Presentations.Count -eq 0`.
  - On timeout (`NEG-VERIFY-003`), terminates **only** `POWERPNT` PIDs newly spawned during this run (`postPids \ preExistingPids`).

## Diagnostic Codes

| Code | Severity | Meaning |
|---|---|---|
| `NEG-VERIFY-001` | warning | Non-Windows platform; PowerPoint COM skipped (`powerpointOpen: "unverified"`) |
| `NEG-VERIFY-002` | error/warning | Invalid timeout/width, missing input file, or non-`.pptx` extension |
| `NEG-VERIFY-003` | error | COM verification exceeded `--timeout` |
| `NEG-VERIFY-004` | error | PowerPoint COM failed to launch, open, or export PNGs |
| `NEG-VERIFY-005` | error | OOXML structural validation failed (COM skipped unless `--force-com` is passed) |

## Surface Support & Limitations

- Local CLI developer/verification tool only (not available inside HTML, PDF, LSP, or browser-safe core).
- **Animations (`animations`) and manual editability (`editability`) are always reported as `unverified`.** Confirming animation playback, font embedding on a clean machine, and manual editing still requires human review in desktop PowerPoint.
- On corrupt files when PowerPoint is already open, PowerPoint may display a modal dialog; pass `--no-com` (default behavior skips COM when OOXML validation fails unless `--force-com` is given).

## How to Test

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm test:coverage
```

`packages/cli/src/verify.test.ts` tests script encoding, CLIXML-safe JSON parsing, option validation, corrupt PPTX preflight, non-Windows warning, `--no-com`, temp-copy isolation, PID-safe timeout killing, COM error reporting, and CLI subprocess `--json` output across all OSes.
