import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateOoxmlBuffer } from "./validate-ooxml.ts";

const args = process.argv.slice(2);
const targets =
  args.length > 0
    ? args.map((p) => resolve(p))
    : existsSync(resolve("out"))
      ? readdirSync(resolve("out"))
          .filter((f) => f.endsWith(".pptx"))
          .sort()
          .map((f) => resolve("out", f))
      : [];

if (targets.length === 0) {
  console.error("No .pptx files found. Run spike scripts first or pass file paths.");
  process.exit(1);
}

let failed = false;
for (const filePath of targets) {
  const bytes = readFileSync(filePath);
  const label = filePath.split(/[\\/]/).pop() ?? filePath;
  const result = validateOoxmlBuffer(bytes, label);
  console.log(`${result.ok ? "PASS" : "FAIL"} ${result.file}`, result.stats);
  for (const err of result.errors) console.error("  ERROR:", err);
  for (const warn of result.warnings) console.warn("  WARN:", warn);
  if (!result.ok) failed = true;
}

if (failed) process.exit(1);
