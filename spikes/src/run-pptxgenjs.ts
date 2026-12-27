import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { tokenizeCodeSample } from "./shared.ts";
import { buildPptxGenJsPptx } from "./spike-pptxgenjs.ts";

const outDir = resolve("out");
mkdirSync(outDir, { recursive: true });

const codeLines = await tokenizeCodeSample();
const t0 = performance.now();
const first = await buildPptxGenJsPptx(codeLines);
const elapsedMs = +(performance.now() - t0).toFixed(1);
const second = await buildPptxGenJsPptx(codeLines);

const h1 = createHash("sha256").update(first).digest("hex").slice(0, 16);
const h2 = createHash("sha256").update(second).digest("hex").slice(0, 16);
const outPath = resolve(outDir, "spike-pptxgenjs.pptx");
writeFileSync(outPath, first);

console.log(
  JSON.stringify(
    {
      approach: "A (PptxGenJS + fflate post-processing)",
      file: outPath,
      bytes: first.length,
      buildMs: elapsedMs,
      deterministic: h1 === h2,
      sha256Prefix: h1,
    },
    null,
    2,
  ),
);
