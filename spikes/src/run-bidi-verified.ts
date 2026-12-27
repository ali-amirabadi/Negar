import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildBidiVerifiedPptx } from "./spike-bidi-verified.ts";
import { validateOoxmlBuffer } from "./validate-ooxml.ts";

const outDir = resolve("out");
mkdirSync(outDir, { recursive: true });

if (/from\s+["']node:/.test(readFileSync(resolve("src/spike-bidi-verified.ts"), "utf8"))) {
  throw new Error("spike-bidi-verified.ts must remain browser-compatible (no node: imports)");
}

const bytes = buildBidiVerifiedPptx();
const validation = validateOoxmlBuffer(bytes, "spike-bidi-verified.pptx");
if (!validation.ok) {
  console.error("Validation failed:", validation.errors);
  process.exit(1);
}

const outPath = resolve(outDir, "spike-bidi-verified.pptx");
writeFileSync(outPath, bytes);
console.log(
  JSON.stringify(
    {
      file: outPath,
      bytes: bytes.length,
      sha256Prefix: createHash("sha256").update(bytes).digest("hex").slice(0, 16),
      validation: validation.stats,
      warnings: validation.warnings,
    },
    null,
    2,
  ),
);
