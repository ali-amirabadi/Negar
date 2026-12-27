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
    external: ["vscode", "playwright", "shiki"],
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
    external: ["playwright", "shiki"],
    sourcemap: false,
    minify: false,
    logLevel: "info",
  }),
]);
