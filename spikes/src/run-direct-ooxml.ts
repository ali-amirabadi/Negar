import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { tokenizeCodeSample } from "./shared.ts";
import { buildDirectOoxmlPptx } from "./spike-direct-ooxml.ts";

const outDir = resolve("out");
mkdirSync(outDir, { recursive: true });

const source = readFileSync(resolve("src/spike-direct-ooxml.ts"), "utf8");
const hasNodeImport = /from\s+["']node:/.test(source);
if (hasNodeImport) {
  throw new Error("spike-direct-ooxml.ts must remain browser-compatible (no node: imports)");
}

const codeLines = await tokenizeCodeSample();
const t0 = performance.now();
const first = buildDirectOoxmlPptx({ codeLines });
const elapsedMs = +(performance.now() - t0).toFixed(1);
const second = buildDirectOoxmlPptx({ codeLines });

const h1 = createHash("sha256").update(first).digest("hex").slice(0, 16);
const h2 = createHash("sha256").update(second).digest("hex").slice(0, 16);
const outPath = resolve(outDir, "spike-direct-ooxml.pptx");
writeFileSync(outPath, first);

console.log(
  JSON.stringify(
    {
      approach: "B (Direct OOXML + fflate)",
      file: outPath,
      bytes: first.length,
      buildMs: elapsedMs,
      deterministic: h1 === h2,
      browserSafe: !hasNodeImport,
      sha256Prefix: h1,
    },
    null,
    2,
  ),
);
