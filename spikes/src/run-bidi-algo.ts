import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { segmentBidiRuns } from "./bidi-segment.ts";
import { REFERENCE_SENTENCES, UNSEEN_SENTENCES, buildBidiAlgoPptx } from "./spike-bidi-algo.ts";
import { validateOoxmlBuffer } from "./validate-ooxml.ts";

const outDir = resolve("out");
mkdirSync(outDir, { recursive: true });

for (const file of ["src/bidi-segment.ts", "src/spike-bidi-algo.ts"]) {
  if (/from\s+["']node:/.test(readFileSync(resolve(file), "utf8"))) {
    throw new Error(`${file} must remain browser-compatible (no node: imports)`);
  }
}

console.log("=== REFERENCE SENTENCE SEGMENTATION ===");
REFERENCE_SENTENCES.forEach((s, i) => {
  console.log(`${i + 1}.`, JSON.stringify(segmentBidiRuns(s, "fa-IR")));
});
console.log("=== UNSEEN SENTENCE SEGMENTATION ===");
UNSEEN_SENTENCES.forEach((s, i) => {
  console.log(`${i + 1}.`, JSON.stringify(segmentBidiRuns(s, "fa-IR")));
});

const bytes = buildBidiAlgoPptx();
const validation = validateOoxmlBuffer(bytes, "spike-bidi-algo.pptx");
if (!validation.ok) {
  console.error("Validation failed:", validation.errors);
  process.exit(1);
}

const outPath = resolve(outDir, "spike-bidi-algo.pptx");
writeFileSync(outPath, bytes);
console.log(
  JSON.stringify(
    {
      file: outPath,
      bytes: bytes.length,
      sha256Prefix: createHash("sha256").update(bytes).digest("hex").slice(0, 16),
      validation: validation.stats,
    },
    null,
    2,
  ),
);
