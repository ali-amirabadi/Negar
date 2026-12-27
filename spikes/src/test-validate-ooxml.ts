import assert from "node:assert/strict";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { buildBidiVerifiedPptx } from "./spike-bidi-verified.ts";
import { validateOoxmlBuffer } from "./validate-ooxml.ts";

// 1. Clean deck must pass with zero errors and zero warnings.
const cleanBytes = buildBidiVerifiedPptx();
const cleanRes = validateOoxmlBuffer(cleanBytes, "clean.pptx");
assert.equal(cleanRes.ok, true, `Expected clean deck to pass, got: ${cleanRes.errors.join("; ")}`);
assert.equal(cleanRes.warnings.length, 0, `Expected zero warnings, got: ${cleanRes.warnings.join("; ")}`);

// Helper to inject text into the first <a:t> of slide1.xml.
function mutateSlide1FirstText(baseZip: Uint8Array, replacement: string): Uint8Array {
  const entries = unzipSync(baseZip);
  const s1 = strFromU8(entries["ppt/slides/slide1.xml"]!);
  const updated = s1.replace(/<a:t>[^<]*<\/a:t>/, `<a:t>${replacement}</a:t>`);
  assert.notEqual(updated, s1, "Mutation must modify slide1.xml");
  entries["ppt/slides/slide1.xml"] = strToU8(updated);
  return zipSync(entries, { level: 0 });
}

// 2. Standalone BiDi-control-only <a:t> run must be rejected as an ERROR.
const ctrlOnlyBytes = mutateSlide1FirstText(cleanBytes, "\u202b");
const ctrlRes = validateOoxmlBuffer(ctrlOnlyBytes, "ctrl-only.pptx");
assert.equal(ctrlRes.ok, false, "Standalone control-only run must fail validation");
assert.ok(
  ctrlRes.errors.some((e) => e.includes("standalone BiDi-control-only")),
  `Expected standalone control-only error, got: ${ctrlRes.errors.join("; ")}`,
);

// 3. Unicode isolate (LRI U+2066) must be rejected as an ERROR.
const isolateBytes = mutateSlide1FirstText(cleanBytes, "test \u2066abc\u2069");
const isoRes = validateOoxmlBuffer(isolateBytes, "isolate.pptx");
assert.equal(isoRes.ok, false, "Unicode directional isolate must fail validation");
assert.ok(
  isoRes.errors.some((e) => e.includes("U+2066..U+2069")),
  `Expected isolate error, got: ${isoRes.errors.join("; ")}`,
);

console.log("PASS: validator accepts clean spike and rejects control-only runs + U+2066..U+2069 isolates.");
