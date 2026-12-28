# ADR-0004: Plugin API Strategy (Explicit Opt-In, IR-Only)

- **Status:** Accepted (2026-12-28)
- **Date:** 2026-12-28
- **Deciders:** Repository owner (`@ali-amirabadi`)

## Context

Phase 3 introduces custom and built-in extensible directives (`::: algorithm`, `::: memory`, `::: qr`, `::: chart`, `::: quiz`, etc.) plus a public Plugin API allowing instructors, teams, or third-party authors to add new Markdown directives or IR transforms.

Negar has strict security and architecture invariants:
1. **Never execute code found in slides:** opening or compiling an untrusted `.md` deck downloaded from the internet or a student submission must **never** execute arbitrary JavaScript.
2. **One `Deck IR`, every output:** plugins must emit standard `Deck IR` nodes (`TextElement`, `ShapeElement`, `ImageElement`, `CodeElement`, `MathElement`, `AnimationTrack`, etc.) so they automatically work in PPTX, HTML, PDF, LSP, and VS Code preview.
3. **Browser-safe core:** `@negar/core`, `@negar/bidi`, `@negar/pptx`, `@negar/html`, and `@negar/themes` contain zero `node:` imports.
4. **Error isolation & actionable diagnostics:** a failing plugin must produce structured diagnostics (`NEG-PLUGIN-*`) with `file`, `line`, `column`, and suggested fix rather than crashing the compiler.

## Options Considered

### Option A: Auto-load plugins declared in `.md` frontmatter (`plugins: ["./my-plugin.js"]`)
- **Rejected (critical security flaw).** Allows any untrusted deck file to achieve arbitrary code execution simply by running `negar build`, opening the file in VS Code, or running LSP diagnostics.

### Option B (Recommended): Explicit User Opt-In Registry + Pure IR-Transform Contract
- **Activation (hard security boundary):**
  - **Frontmatter & slide body cannot load code.** If a deck references `plugins:` in frontmatter, the parser ignores it and emits a warning (`NEG-PLUGIN-001`) explaining how to enable plugins explicitly.
  - **CLI:** `--plugin <path-or-package>` flag or explicit user-owned workspace config (e.g., `negar.config.json` *never* auto-executed without an explicit `--trust-plugins` / user allowlist flag, or CLI flags passed directly by the user).
  - **VS Code extension:** disabled by default; requires an explicit Workspace/User allowlist setting (`negar.trustedPlugins`) storing approved plugin paths/IDs (with a confirmation prompt showing path and SHA256 hash when trusting a local file).
  - **LSP:** runs only built-in directives unless explicitly passed trusted plugins by the host process.
- **Browser-safe API contract (`@negar/core`):**
  ```ts
  export interface NegarDirectiveContext {
    readonly directive: string;
    readonly args: string;
    readonly body: string;
    readonly attrs: Readonly<Record<string, string>>;
    readonly location: SourceLocation;
    readonly theme: ThemeTokens;
    readonly direction: "rtl" | "ltr";
    readonly readDeckFile?: (relPath: string) => Uint8Array | string | null; // sandboxed!
  }

  export interface NegarPlugin {
    readonly id: string;
    readonly version: string;
    readonly directives?: Readonly<
      Record<string, (ctx: NegarDirectiveContext) => PluginDirectiveResult>
    >;
    readonly transformIr?: (deck: DeckIR) => { deck: DeckIR; diagnostics: Diagnostic[] };
  }
  ```
- **Sandboxed file access:** plugins never receive raw `fs` helpers; optional `readDeckFile` delegates strictly to the host's `validateRelativePath` + `realpathSync` deck-root sandbox.
- **Error isolation:** every plugin invocation runs inside `try/catch`; thrown exceptions or invalid returned IR shapes (validated via Zod / structural guard) are converted to `NEG-PLUGIN-002` / `NEG-PLUGIN-003` errors with directive line/column.
- **Zero new dependencies:** pure TypeScript interfaces in `@negar/core` + dynamic `import()` in Node hosts (`@negar/cli`, `negar-vscode`).

### Option C: WebAssembly (WASM) / Isolated VM Sandbox for Untrusted Plugins
- **Deferred (future option).** Full QuickJS/WASM plugin sandboxing adds significant bundle weight and complexity before real third-party plugin demand exists. Option B's pure `NegarPlugin` IR interface is intentionally serializable so a WASM runner can host the same contract later without breaking plugin definitions.

## Diagnostic Codes (Planned for Stage 4)
- `NEG-PLUGIN-001` (warning): `.md` frontmatter attempted to declare plugins; ignored for security.
- `NEG-PLUGIN-002` (error): plugin failed to load or threw during execution.
- `NEG-PLUGIN-003` (error): plugin returned invalid `Deck IR` output.
- `NEG-PLUGIN-004` (error): duplicate plugin ID or conflicting directive name.

## Consequences

- Opening or compiling any untrusted Markdown deck remains completely safe (zero arbitrary code execution).
- Built-in Stage 1–3 directives (`quiz`, `mermaid`, `chart`, `qr`, `memory`, `algorithm`) will follow the same IR-only contract, proving the API before exposing it publicly in Stage 4.
- Third-party local JS plugins are treated as **user-trusted code**; documentation must state clearly that enabling a plugin grants it the host process's OS permissions until a WASM sandbox is introduced.
