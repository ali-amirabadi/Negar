import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createDiagnostic,
  type Diagnostic,
  type NegarPlugin,
  validateRelativePath,
} from "@negar/core";
import { isPathInsideRoot } from "./fs-sandbox.ts";

const MAX_PLUGIN_READ_BYTES = 1024 * 1024; // 1 MB

export interface LoadedPluginsResult {
  readonly plugins: NegarPlugin[];
  readonly diagnostics: Diagnostic[];
  readonly digests: ReadonlyArray<{
    readonly id: string;
    readonly path: string;
    readonly sha256: string;
  }>;
}

/**
 * Create a sandboxed file reader exposed to explicitly trusted plugins.
 * Restricts reads to regular files inside `rootDir` (<= 1 MB) after symlink resolution.
 */
export function createSandboxedDeckFileReader(
  rootDir: string,
): (relPath: string) => Uint8Array | null {
  const realRoot = realpathSync(resolve(rootDir));
  return (relPath: string): Uint8Array | null => {
    const checked = validateRelativePath(relPath, "<plugin>");
    if (!checked.ok) return null;
    const candidate = resolve(realRoot, ...checked.normalized.split("/"));
    if (!existsSync(candidate)) return null;
    try {
      const realTarget = realpathSync(candidate);
      if (!isPathInsideRoot(realTarget, realRoot)) return null;
      const st = statSync(realTarget);
      if (!st.isFile() || st.size > MAX_PLUGIN_READ_BYTES) return null;
      return new Uint8Array(readFileSync(realTarget));
    } catch {
      return null;
    }
  };
}

/**
 * Explicitly load local JS/MJS plugin modules requested by the user (`--plugin <path>`).
 * Never called for frontmatter or slide body content.
 */
export async function loadPluginsFromPaths(
  paths: readonly string[],
  cwd: string = process.cwd(),
): Promise<LoadedPluginsResult> {
  const plugins: NegarPlugin[] = [];
  const diagnostics: Diagnostic[] = [];
  const digests: Array<{ id: string; path: string; sha256: string }> = [];

  for (const rawPath of paths) {
    const absPath = resolve(cwd, rawPath);
    if (!existsSync(absPath)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PLUGIN-002",
          "error",
          `Plugin file not found: '${rawPath}'.`,
          { file: rawPath, line: 1, column: 1 },
          "Provide an existing path to a local plugin module via `--plugin <path>`.",
        ),
      );
      continue;
    }
    try {
      const fileBytes = readFileSync(absPath);
      const sha256 = createHash("sha256").update(fileBytes).digest("hex");
      const mod = (await import(pathToFileURL(absPath).href)) as {
        default?: unknown;
        plugin?: unknown;
      };
      const candidate = (mod.default ?? mod.plugin) as Partial<NegarPlugin> | undefined;
      if (
        !candidate ||
        typeof candidate !== "object" ||
        typeof candidate.id !== "string" ||
        typeof candidate.version !== "string"
      ) {
        diagnostics.push(
          createDiagnostic(
            "NEG-PLUGIN-002",
            "error",
            `Plugin '${rawPath}' must export a default object with string 'id' and 'version'.`,
            { file: rawPath, line: 1, column: 1 },
            "Use `export default { id: 'my-plugin', version: '1.0.0', directives: { ... } }`.",
          ),
        );
        continue;
      }
      plugins.push(candidate as NegarPlugin);
      digests.push({ id: candidate.id, path: absPath, sha256 });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      diagnostics.push(
        createDiagnostic(
          "NEG-PLUGIN-002",
          "error",
          `Failed to load plugin '${rawPath}': ${message}`,
          { file: rawPath, line: 1, column: 1 },
          "Check the module syntax and ensure it exports a valid NegarPlugin object.",
        ),
      );
    }
  }

  return { plugins, diagnostics, digests };
}
