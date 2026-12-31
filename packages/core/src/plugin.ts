import { createDiagnostic, type Diagnostic, type SourceLocation } from "./diagnostics.ts";
import {
  type DeckIR,
  DeckIRSchema,
  type ResolvedDirection,
  type SlideElement,
  SlideElementSchema,
} from "./ir.ts";
import type { ThemeTokens } from "./theme.ts";

export const BUILT_IN_DIRECTIVES: ReadonlySet<string> = new Set([
  "notes",
  "timeline",
  "quiz",
  "chart",
  "memory",
  "algorithm",
  "qr",
  "diagram",
  "mermaid",
  "only",
  "columns",
  "comparison",
]);

const DIRECTIVE_NAME_RE = /^[a-z][a-z0-9_-]*$/;

export interface NegarDirectiveContext {
  readonly directive: string;
  readonly arg: string;
  readonly args: string;
  readonly body: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly location: SourceLocation;
  readonly theme?: ThemeTokens;
  readonly direction: ResolvedDirection;
  readonly makeId: (prefix: string) => string;
  readonly readDeckFile?: (relPath: string) => Uint8Array | string | null;
}

export interface PluginDirectiveResult {
  readonly elements?: readonly SlideElement[];
  readonly diagnostics?: readonly Diagnostic[];
}

export interface PluginTransformResult {
  readonly deck: DeckIR;
  readonly diagnostics?: readonly Diagnostic[];
}

export interface NegarPlugin {
  readonly id: string;
  readonly version: string;
  readonly directives?: Readonly<
    Record<string, (ctx: NegarDirectiveContext) => PluginDirectiveResult>
  >;
  readonly transformIr?: (deck: DeckIR) => PluginTransformResult;
}

export interface RegisteredDirectiveHandler {
  readonly pluginId: string;
  readonly handler: (ctx: NegarDirectiveContext) => PluginDirectiveResult;
}

export interface PluginRegistry {
  readonly plugins: readonly NegarPlugin[];
  readonly directiveNames: ReadonlySet<string>;
  readonly handlers: ReadonlyMap<string, RegisteredDirectiveHandler>;
  readonly diagnostics: Diagnostic[];
}

/**
 * Build a validated registry from explicitly trusted `NegarPlugin` objects.
 * Rejects duplicate plugin IDs, invalid directive names, and conflicts with built-in
 * or previously registered directives using `NEG-PLUGIN-004`.
 * Browser-safe: zero `node:` imports.
 */
export function createPluginRegistry(plugins: readonly NegarPlugin[]): PluginRegistry {
  const diagnostics: Diagnostic[] = [];
  const accepted: NegarPlugin[] = [];
  const seenIds = new Set<string>();
  const handlers = new Map<string, RegisteredDirectiveHandler>();
  const directiveNames = new Set<string>();

  for (const plugin of plugins) {
    const pluginId = typeof plugin?.id === "string" ? plugin.id.trim() : "";
    const version = typeof plugin?.version === "string" ? plugin.version.trim() : "";
    if (!pluginId || !version) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PLUGIN-002",
          "error",
          "Plugin module is missing a valid string 'id' or 'version'.",
          { file: "<plugin>", line: 1, column: 1 },
          "Export `{ id: 'my-plugin', version: '1.0.0', directives: { ... } }` from the plugin module.",
        ),
      );
      continue;
    }
    if (seenIds.has(pluginId)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PLUGIN-004",
          "error",
          `Duplicate plugin id '${pluginId}'.`,
          { file: "<plugin>", line: 1, column: 1 },
          "Remove the duplicate `--plugin` entry or rename the plugin id.",
        ),
      );
      continue;
    }
    seenIds.add(pluginId);

    if (plugin.directives) {
      for (const [rawName, handler] of Object.entries(plugin.directives)) {
        const name = rawName.trim().toLowerCase();
        if (!DIRECTIVE_NAME_RE.test(name)) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PLUGIN-004",
              "error",
              `Plugin '${pluginId}' declared invalid directive name '${rawName}'.`,
              { file: "<plugin>", line: 1, column: 1 },
              "Use lowercase ASCII letters, digits, '-' or '_' starting with a letter.",
            ),
          );
          continue;
        }
        if (BUILT_IN_DIRECTIVES.has(name)) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PLUGIN-004",
              "error",
              `Plugin '${pluginId}' cannot override built-in directive '::: ${name}'.`,
              { file: "<plugin>", line: 1, column: 1 },
              `Choose a custom directive name other than '${name}'.`,
            ),
          );
          continue;
        }
        const existing = handlers.get(name);
        if (existing) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PLUGIN-004",
              "error",
              `Directive '::: ${name}' in plugin '${pluginId}' conflicts with plugin '${existing.pluginId}'.`,
              { file: "<plugin>", line: 1, column: 1 },
              "Disable one of the conflicting plugins or rename the directive.",
            ),
          );
          continue;
        }
        if (typeof handler !== "function") {
          diagnostics.push(
            createDiagnostic(
              "NEG-PLUGIN-002",
              "error",
              `Directive '::: ${name}' in plugin '${pluginId}' is not a function.`,
              { file: "<plugin>", line: 1, column: 1 },
              `Provide a handler function for directive '${name}'.`,
            ),
          );
          continue;
        }
        handlers.set(name, { pluginId, handler });
        directiveNames.add(name);
      }
    }
    accepted.push(plugin);
  }

  return {
    plugins: accepted,
    directiveNames,
    handlers,
    diagnostics,
  };
}

/**
 * Execute a registered plugin directive handler inside an error-isolation boundary
 * and validate every returned element against `SlideElementSchema`.
 */
export function executePluginDirective(
  registry: PluginRegistry,
  name: string,
  ctx: NegarDirectiveContext,
): { elements: SlideElement[]; diagnostics: Diagnostic[] } {
  const entry = registry.handlers.get(name);
  if (!entry) {
    return { elements: [], diagnostics: [] };
  }
  const diagnostics: Diagnostic[] = [];
  let result: PluginDirectiveResult;
  try {
    result = entry.handler(ctx);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    diagnostics.push(
      createDiagnostic(
        "NEG-PLUGIN-002",
        "error",
        `Plugin '${entry.pluginId}' threw in directive '::: ${name}': ${message}`,
        ctx.location,
        "Fix the exception in the plugin directive handler or remove the `--plugin` flag.",
      ),
    );
    return { elements: [], diagnostics };
  }

  if (!result || typeof result !== "object") {
    diagnostics.push(
      createDiagnostic(
        "NEG-PLUGIN-003",
        "error",
        `Plugin '${entry.pluginId}' returned an invalid result for directive '::: ${name}'.`,
        ctx.location,
        "Return `{ elements?: SlideElement[], diagnostics?: Diagnostic[] }`.",
      ),
    );
    return { elements: [], diagnostics };
  }

  if (result.diagnostics) {
    diagnostics.push(...result.diagnostics);
  }
  const elements: SlideElement[] = [];
  for (const rawEl of result.elements ?? []) {
    const parsed = SlideElementSchema.safeParse(rawEl);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const detail = issue
        ? `${issue.path.join(".") || "root"}: ${issue.message}`
        : "schema mismatch";
      diagnostics.push(
        createDiagnostic(
          "NEG-PLUGIN-003",
          "error",
          `Plugin '${entry.pluginId}' emitted an invalid Deck IR element for '::: ${name}' (${detail}).`,
          ctx.location,
          "Return valid standard `Deck IR` element objects matching `SlideElementSchema`.",
        ),
      );
      continue;
    }
    elements.push(parsed.data);
  }
  return { elements, diagnostics };
}

/**
 * Run optional `transformIr` hooks across registered plugins with error isolation
 * and strict `DeckIRSchema` validation.
 */
export function runPluginTransforms(
  registry: PluginRegistry,
  deck: DeckIR,
): { deck: DeckIR; diagnostics: Diagnostic[] } {
  let current = deck;
  const diagnostics: Diagnostic[] = [];

  for (const plugin of registry.plugins) {
    if (!plugin.transformIr) continue;
    try {
      const res = plugin.transformIr(current);
      if (res.diagnostics) {
        diagnostics.push(...res.diagnostics);
      }
      const checked = DeckIRSchema.safeParse(res.deck);
      if (!checked.success) {
        const issue = checked.error.issues[0];
        const detail = issue
          ? `${issue.path.join(".") || "root"}: ${issue.message}`
          : "schema mismatch";
        diagnostics.push(
          createDiagnostic(
            "NEG-PLUGIN-003",
            "error",
            `Plugin '${plugin.id}' returned an invalid DeckIR from transformIr (${detail}).`,
            { file: "<plugin>", line: 1, column: 1 },
            "Return a valid `DeckIR` object matching `DeckIRSchema`.",
          ),
        );
        continue;
      }
      current = checked.data;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      diagnostics.push(
        createDiagnostic(
          "NEG-PLUGIN-002",
          "error",
          `Plugin '${plugin.id}' threw in transformIr: ${message}`,
          { file: "<plugin>", line: 1, column: 1 },
          "Fix the exception inside `transformIr` or remove the `--plugin` flag.",
        ),
      );
    }
  }
  return { deck: current, diagnostics };
}
