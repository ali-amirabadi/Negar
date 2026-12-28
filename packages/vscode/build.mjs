import { mkdirSync } from "node:fs";
import { build } from "esbuild";

mkdirSync("dist", { recursive: true });

await Promise.all([
  build({
    entryPoints: ["src/extension.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    outfile: "dist/extension.cjs",
    // Keep `vscode` (host API) and `playwright` (optional runtime peer) external;
    // bundle `shiki` so code highlighting matches the CLI inside the standalone .vsix.
    external: ["vscode", "playwright"],
    sourcemap: false,
    minify: false,
    logLevel: "info",
  }),
  build({
    entryPoints: ["../lsp/src/server.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    outfile: "dist/server.cjs",
    external: ["playwright"],
    sourcemap: false,
    minify: false,
    logLevel: "info",
  }),
]);
