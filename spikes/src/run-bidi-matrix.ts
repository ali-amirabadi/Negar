import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildBidiMatrixPptx } from "./spike-bidi-matrix.ts";
import { validateOoxmlBuffer } from "./validate-ooxml.ts";

const outDir = resolve("out");
mkdirSync(outDir, { recursive: true });

const source = readFileSync(resolve("src/spike-bidi-matrix.ts"), "utf8");
if (/from\s+["']node:/.test(source)) {
  throw new Error("spike-bidi-matrix.ts must remain browser-compatible (no node: imports)");
}

const bytes = buildBidiMatrixPptx();
const validation = validateOoxmlBuffer(bytes, "spike-bidi-matrix.pptx");
if (!validation.ok) {
  console.error("Validation failed:", validation.errors);
  process.exit(1);
}

const outPath = resolve(outDir, "spike-bidi-matrix.pptx");
writeFileSync(outPath, bytes);
console.log(
  JSON.stringify(
    {
      file: outPath,
      bytes: bytes.length,
      sha256Prefix: createHash("sha256").update(bytes).digest("hex").slice(0, 16),
      isolatesForbiddenChecked: true,
      validation: validation.stats,
    },
    null,
    2,
  ),
);
