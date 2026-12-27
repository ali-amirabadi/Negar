import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { tokenizeCodeSample } from "./shared.ts";
import { buildDirectOoxmlPptx } from "./spike-direct-ooxml.ts";
import { buildEmbeddedFontPayload } from "./spike-font-embed.ts";

const outDir = resolve("out");
mkdirSync(outDir, { recursive: true });

const fontsDir = resolve("../assets/fonts/vazirmatn");
const regTtf = readFileSync(resolve(fontsDir, "Vazirmatn-Regular.ttf"));
const boldTtf = readFileSync(resolve(fontsDir, "Vazirmatn-Bold.ttf"));

const codeLines = await tokenizeCodeSample();
const t0 = performance.now();
const embedded = buildEmbeddedFontPayload("Vazirmatn", regTtf, boldTtf);
const pptx = buildDirectOoxmlPptx({ codeLines, embeddedFonts: [embedded] });
const elapsedMs = +(performance.now() - t0).toFixed(1);

const hash = createHash("sha256").update(pptx).digest("hex").slice(0, 16);
const outPath = resolve(outDir, "spike-font-embed.pptx");
writeFileSync(outPath, pptx);

console.log(
  JSON.stringify(
    {
      experiment: "Vazirmatn static Regular + Bold in uncompressed W3C EOT v0x00020002 (.fntdata)",
      file: outPath,
      bytes: pptx.length,
      regularTtfBytes: regTtf.length,
      boldTtfBytes: boldTtf.length,
      buildMs: elapsedMs,
      sha256Prefix: hash,
    },
    null,
    2,
  ),
);
