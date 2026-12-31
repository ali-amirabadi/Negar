import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const esbuild = require(resolve("packages/vscode/node_modules/esbuild"));

const OUT_DIR = resolve("out/browser-spike");
rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const FIXTURE_MD = `---
title: آزمون کامپایلر نگار در مرورگر
author: مهندسی کامپیوتر
date: jalali:2026-12-31
lang: fa
digits: persian
theme: negar-light
header: "آزمایش مرورگر"
footer: "{{title}} | اسلاید {{slide}} از {{total}}"
bibliography: ./refs.bib
citationStyle: ieee
progressBar: true
---

## اسلاید اول: BiDi، ریاضی و کد {transition=morph morph=t1}

ساختار \`std::vector<int>\` در C++ با پرچم --plugin و فرمول $O(n \\log n)$ طبق [@cormen2022].

- گام اول {anim=fade-up click}
- گام دوم {anim=fade with delay=0.2s}

$$\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$$

\`\`\`cpp
int mid = (lo + hi) / 2; // محاسبه‌ی میانه
\`\`\`

---

@include ./part.md

---

## نمودار، Mermaid، QR، حافظه و الگوریتم

::: chart
type: bar
title: تأخیر حافظه
data: ./data.csv
x: Level
y: Latency
:::

::: qr
url: https://github.com/ali-amirabadi/Negar
label: مخزن نگار
:::

---

## فلوچارت و sequenceDiagram

::: mermaid
flowchart TD
  Start["شروع"] --> Check{"شرط؟"}
  Check -->|"بله"| End["پایان"]
:::

::: mermaid
sequenceDiagram
  participant C as کلاینت
  participant S as سرور
  C->>S: درخواست
  S-->>C: پاسخ
:::

---

## حافظه و الگوریتم

::: memory
title: پشته و هیپ
stack:
  - n = 4
  - p = ptr:h1
heap:
  - id: h1
    label: آرایه
    cells: [10, 20, 30]
    highlight: [1]
:::

::: algorithm mergesort
input: [38, 27, 43, 10]
:::

::: algorithm bfs
start: S
edges:
  - S -> A, B
  - A -> C
:::

---

## کوییز

::: quiz
question: پیچیدگی Merge Sort چیست؟
- الف) O(n)
- ب) O(n log n)
answer: ب
explanation: تقسیم لگاریتمی و ادغام خطی.
:::
`;

const VIRTUAL_FILES = {
  "part.md": "## بخش include‌شده\n\nمتن از فایل حافظه با تصویر:\n\n![نقطه آزمایشی](./dot.png)\n",
  "data.csv": "Level,Latency\nL1,4\nL2,12\nRAM,180\n",
  "refs.bib": `@book{cormen2022,
  title={Introduction to Algorithms},
  author={Cormen, Thomas H.},
  year={2022},
  publisher={MIT Press}
}
`,
};

// Entry file bundled for browser/Web Worker (zero node: imports)
const WORKER_ENTRY_SOURCE = `
import { applyBidiToDeck } from "./packages/bidi/dist/index.js";
import { analyzeDeckHealth, layoutDeck, parseDeck } from "./packages/core/dist/index.js";
import { renderHtml } from "./packages/html/dist/index.js";
import { highlightDeckCode, renderPptxWithDiagnostics, validateOoxmlBuffer } from "./packages/pptx/dist/index.js";
import { getTheme, lightTheme } from "./packages/themes/dist/index.js";

function makeResolver(vfiles) {
  return {
    resolveCanonical(specifier) {
      const cleaned = specifier.replace(/^\\.\\//, "");
      if (cleaned.includes("..")) return null;
      return Object.prototype.hasOwnProperty.call(vfiles, cleaned) ? cleaned : null;
    },
    readText(canonicalPath) {
      return vfiles[canonicalPath] ?? null;
    },
  };
}

export async function compileAll({ markdown, vfiles, pngBytes, useShiki }) {
  const t0 = performance.now();
  const parsed = parseDeck(markdown, { file: "deck.md", includeResolver: makeResolver(vfiles) });
  const tParse = performance.now();
  const withBidi = applyBidiToDeck(parsed);
  const theme = getTheme(parsed.metadata.theme) ?? lightTheme;
  const assets = [{
    id: "dot.png",
    sourcePath: "./dot.png",
    mimeType: "image/png",
    bytes: new Uint8Array(pngBytes),
    widthPx: 1,
    heightPx: 1,
  }];
  // Map parsed image src "./dot.png" to asset id
  const ir = layoutDeck(withBidi, { theme, assets });
  const tLayout = performance.now();
  const doctor = analyzeDeckHealth(ir);
  const tDoctor = performance.now();
  let finalIr = ir;
  let shikiError = null;
  if (useShiki) {
    try {
      finalIr = await highlightDeckCode(ir);
    } catch (err) {
      shikiError = String(err && err.stack ? err.stack : err);
    }
  }
  const tShiki = performance.now();
  const html = renderHtml(finalIr);
  const tHtml = performance.now();
  const pptxRes = renderPptxWithDiagnostics(finalIr);
  const tPptx = performance.now();
  const validation = validateOoxmlBuffer(pptxRes.bytes, "browser.pptx");
  const tValidate = performance.now();
  const codeColors = [];
  for (const s of finalIr.slides) {
    for (const b of s.boxes) {
      if (b.element.kind === "code") {
        for (const l of b.element.lines) {
          for (const tok of l.tokens) {
            if (tok.color) codeColors.push(tok.color);
          }
        }
      }
    }
  }
  return {
    timings: {
      parseMs: +(tParse - t0).toFixed(1),
      layoutMs: +(tLayout - tParse).toFixed(1),
      doctorMs: +(tDoctor - tLayout).toFixed(1),
      shikiMs: +(tShiki - tDoctor).toFixed(1),
      htmlMs: +(tHtml - tShiki).toFixed(1),
      pptxMs: +(tPptx - tHtml).toFixed(1),
      validateMs: +(tValidate - tPptx).toFixed(1),
      totalMs: +(tValidate - t0).toFixed(1),
    },
    diagnostics: [...parsed.diagnostics, ...ir.diagnostics, ...pptxRes.diagnostics].map((d) => ({
      code: d.code,
      severity: d.severity,
      message: d.message,
    })),
    doctorOk: doctor.ok,
    doctorFindings: doctor.diagnostics.length,
    slides: ir.slides.length,
    shikiError,
    shikiTokenColorCount: codeColors.length,
    htmlBytes: html.length,
    pptxBytesLen: pptxRes.bytes.length,
    pptxBytes: Array.from(pptxRes.bytes),
    validation: {
      ok: validation.ok,
      errors: validation.errors,
      warnings: validation.warnings,
      stats: validation.stats,
    },
    hasLri: html.includes("\\u2066"),
    hasMathml: html.includes("<math"),
    hasMermaidSvg: html.includes("negar-diagram"),
    hasQrSvg: html.includes("negar-qr"),
    hasChartSvg: html.includes("negar-chart"),
    hasMemorySvg: html.includes("negar-memory"),
    hasAlgoSvg: html.includes("negar-algo"),
  };
}
`;

// Also test a Slim Shiki-free bundle (with shiki stubbed) AND a core-only bundle
const WORKER_ENTRY_FILE = join(OUT_DIR, "entry.mjs");
writeFileSync(WORKER_ENTRY_FILE, WORKER_ENTRY_SOURCE.replaceAll("./packages/", resolve("packages").replaceAll("\\", "/") + "/"), "utf8");

async function scanNodeBuiltins(metafile) {
  const hits = new Set();
  for (const [, info] of Object.entries(metafile.inputs)) {
    for (const imp of info.imports) {
      if (imp.path.startsWith("node:") || ["fs", "path", "crypto", "os", "stream", "util", "buffer", "module", "url", "child_process", "worker_threads"].includes(imp.path)) {
        hits.add(`${imp.path} (external=${imp.external})`);
      }
    }
  }
  return [...hits].sort();
}

async function bundleVariant(name, opts) {
  try {
    const res = await esbuild.build({
      entryPoints: [WORKER_ENTRY_FILE],
      bundle: true,
      platform: "browser",
      format: "esm",
      target: "es2022",
      minify: true,
      metafile: true,
      logLevel: "silent",
      ...opts,
    });
    const outFiles = Object.entries(res.metafile.outputs);
    let totalRaw = 0;
    let totalGzip = 0;
    const largest = [];
    for (const [f, info] of outFiles) {
      if (!f.endsWith(".js") && !f.endsWith(".mjs") && !f.endsWith(".wasm")) continue;
      const abs = resolve(f);
      const buf = readFileSync(abs);
      totalRaw += buf.length;
      totalGzip += gzipSync(buf).length;
      largest.push({ file: f.replace(/^.*browser-spike[\\/]/, ""), bytes: buf.length });
    }
    largest.sort((a, b) => b.bytes - a.bytes);
    const nodeHits = await scanNodeBuiltins(res.metafile);
    return {
      name,
      ok: true,
      chunkCount: outFiles.length,
      totalRaw,
      totalGzip,
      topChunks: largest.slice(0, 8),
      warnings: res.warnings.map((w) => w.text),
      nodeHits,
    };
  } catch (err) {
    return {
      name,
      ok: false,
      errors: (err.errors || [err]).map((e) => e.text || String(e)),
    };
  }
}

  // Check `worker` condition first (or alias `decode-named-character-reference` -> pure-JS `index.js`)
  const pureDecodePlugin = {
    name: "pure-decode-named-character-reference",
    setup(build) {
      build.onResolve({ filter: /^decode-named-character-reference$/ }, () => ({
        path: resolve("node_modules/.pnpm/decode-named-character-reference@1.3.0/node_modules/decode-named-character-reference/index.js"),
      }));
    },
  };

  console.log("=== 1. BUNDLE ANALYSIS (esbuild platform:browser + worker-safe decode) ===");
const fullSplit = await bundleVariant("full-with-shiki-splitting", {
  outdir: join(OUT_DIR, "dist-full-split"),
  splitting: true,
  plugins: [pureDecodePlugin],
});
console.log("full-with-shiki-splitting:", JSON.stringify({
  ok: fullSplit.ok,
  chunkCount: fullSplit.chunkCount,
  rawMB: fullSplit.ok ? +(fullSplit.totalRaw / 1e6).toFixed(2) : null,
  gzipMB: fullSplit.ok ? +(fullSplit.totalGzip / 1e6).toFixed(2) : null,
  topChunks: fullSplit.topChunks,
  nodeHits: fullSplit.nodeHits,
  warnings: fullSplit.warnings?.slice(0, 5),
  errors: fullSplit.errors?.slice(0, 8),
}, null, 2));

const fullSingle = await bundleVariant("full-with-shiki-single", {
  outfile: join(OUT_DIR, "dist-full-single/worker.mjs"),
  splitting: false,
  plugins: [pureDecodePlugin],
});
console.log("full-with-shiki-single:", JSON.stringify({
  ok: fullSingle.ok,
  rawMB: fullSingle.ok ? +(fullSingle.totalRaw / 1e6).toFixed(2) : null,
  gzipMB: fullSingle.ok ? +(fullSingle.totalGzip / 1e6).toFixed(2) : null,
  nodeHits: fullSingle.nodeHits,
  warnings: fullSingle.warnings?.slice(0, 5),
  errors: fullSingle.errors?.slice(0, 8),
}, null, 2));

const noShiki = await bundleVariant("no-shiki-single", {
  outfile: join(OUT_DIR, "dist-no-shiki/worker.mjs"),
  splitting: false,
  plugins: [pureDecodePlugin, {
    name: "stub-shiki",
    setup(build) {
      build.onResolve({ filter: /^shiki$/ }, () => ({ path: "shiki", namespace: "stub-shiki" }));
      build.onLoad({ filter: /.*/, namespace: "stub-shiki" }, () => ({
        contents: "export const bundledLanguages = {}; export async function createHighlighter() { throw new Error('shiki stubbed'); }",
        loader: "js",
      }));
    },
  }],
});
console.log("no-shiki-single:", JSON.stringify({
  ok: noShiki.ok,
  rawMB: noShiki.ok ? +(noShiki.totalRaw / 1e6).toFixed(2) : null,
  gzipMB: noShiki.ok ? +(noShiki.totalGzip / 1e6).toFixed(2) : null,
  nodeHits: noShiki.nodeHits,
  warnings: noShiki.warnings?.slice(0, 5),
  errors: noShiki.errors?.slice(0, 8),
}, null, 2));

// Measure @mermaid-js/* share separately (stubbing mermaid)
const noMermaidNoShiki = await bundleVariant("no-mermaid-no-shiki", {
  outfile: join(OUT_DIR, "dist-no-mermaid/worker.mjs"),
  splitting: false,
  plugins: [pureDecodePlugin, {
    name: "stub-shiki-and-mermaid",
    setup(build) {
      build.onResolve({ filter: /^shiki$/ }, () => ({ path: "shiki", namespace: "stub-shiki" }));
      build.onLoad({ filter: /.*/, namespace: "stub-shiki" }, () => ({
        contents: "export const bundledLanguages = {}; export async function createHighlighter() { throw new Error('shiki stubbed'); }",
        loader: "js",
      }));
      build.onResolve({ filter: /^@mermaid-js\// }, (args) => ({ path: args.path, namespace: "stub-mermaid" }));
      build.onLoad({ filter: /.*/, namespace: "stub-mermaid" }, () => ({
        contents: "export const parseFlowchart = () => ({ nodes: [], edges: [], subgraphs: [] }); export const parseSequence = () => ({ actors: [], messages: [], notes: [] });",
        loader: "js",
      }));
    },
  }],
});
console.log("no-mermaid-no-shiki:", JSON.stringify({
  ok: noMermaidNoShiki.ok,
  rawMB: noMermaidNoShiki.ok ? +(noMermaidNoShiki.totalRaw / 1e6).toFixed(2) : null,
  gzipMB: noMermaidNoShiki.ok ? +(noMermaidNoShiki.totalGzip / 1e6).toFixed(2) : null,
  nodeHits: noMermaidNoShiki.nodeHits,
}, null, 2));

// Also test a minimal Shiki subset (shiki/core + JS regex engine + 2 themes + 3 langs)
const SHIKI_SUBSET_ENTRY = join(OUT_DIR, "shiki-subset.mjs");
writeFileSync(SHIKI_SUBSET_ENTRY, `
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import githubDark from "shiki/themes/github-dark.mjs";
import githubLight from "shiki/themes/github-light.mjs";
import langCpp from "shiki/langs/cpp.mjs";
import langTs from "shiki/langs/typescript.mjs";
import langPy from "shiki/langs/python.mjs";
import langJava from "shiki/langs/java.mjs";
import langC from "shiki/langs/c.mjs";
import langBash from "shiki/langs/bash.mjs";
import langJson from "shiki/langs/json.mjs";
import langYaml from "shiki/langs/yaml.mjs";
import langSql from "shiki/langs/sql.mjs";
import langAsm from "shiki/langs/asm.mjs";
export async function makeSubsetHighlighter() {
  return createHighlighterCore({
    themes: [githubDark, githubLight],
    langs: [langCpp, langTs, langPy, langJava, langC, langBash, langJson, langYaml, langSql, langAsm],
    engine: createJavaScriptRegexEngine(),
  });
}
`, "utf8");
try {
  const shikiRes = await esbuild.build({
    entryPoints: [SHIKI_SUBSET_ENTRY],
    bundle: true,
    platform: "browser",
    format: "esm",
    target: "es2022",
    minify: true,
    metafile: true,
    outfile: join(OUT_DIR, "shiki-subset-out.mjs"),
    logLevel: "silent",
    nodePaths: [resolve("packages/pptx/node_modules")],
  });
  const buf = readFileSync(join(OUT_DIR, "shiki-subset-out.mjs"));
  console.log("shiki-core-js-engine-10langs:", JSON.stringify({
    ok: true,
    rawKB: +(buf.length / 1024).toFixed(1),
    gzipKB: +(gzipSync(buf).length / 1024).toFixed(1),
    nodeHits: await scanNodeBuiltins(shikiRes.metafile),
  }));
} catch (err) {
  console.log("shiki-core-js-engine-10langs:", JSON.stringify({
    ok: false,
    errors: (err.errors || [err]).map((e) => e.text || String(e)).slice(0, 8),
  }));
}

// 2. Compare Node compile output vs Chromium Web Worker output
console.log("=== 2. NODE BASELINE COMPILE ===");
const { applyBidiToDeck } = await import(pathToFileURL(resolve("packages/bidi/dist/index.js")).href);
const { layoutDeck, parseDeck } = await import(pathToFileURL(resolve("packages/core/dist/index.js")).href);
const { highlightDeckCode, renderPptxWithDiagnostics } = await import(pathToFileURL(resolve("packages/pptx/dist/index.js")).href);
const { getTheme, lightTheme } = await import(pathToFileURL(resolve("packages/themes/dist/index.js")).href);

const nodeResolver = {
  resolveCanonical(spec) {
    const c = spec.replace(/^\.\//, "");
    return Object.prototype.hasOwnProperty.call(VIRTUAL_FILES, c) ? c : null;
  },
  readText(c) {
    return VIRTUAL_FILES[c] ?? null;
  },
};
const nodeParsed = parseDeck(FIXTURE_MD, { file: "deck.md", includeResolver: nodeResolver });
const nodeIr = layoutDeck(applyBidiToDeck(nodeParsed), {
  theme: getTheme(nodeParsed.metadata.theme) ?? lightTheme,
  assets: [{ id: "dot.png", sourcePath: "./dot.png", mimeType: "image/png", bytes: TINY_PNG_BYTES, widthPx: 1, heightPx: 1 }],
});
const nodeNoShikiPptx = renderPptxWithDiagnostics(nodeIr);
const nodeNoShikiHash = createHash("sha256").update(nodeNoShikiPptx.bytes).digest("hex");
let nodeShikiHash = null;
let nodeShikiLen = null;
try {
  const nodeWithShiki = await highlightDeckCode(nodeIr);
  const res = renderPptxWithDiagnostics(nodeWithShiki);
  nodeShikiLen = res.bytes.length;
  nodeShikiHash = createHash("sha256").update(res.bytes).digest("hex");
} catch (err) {
  console.log("node Shiki error:", err);
}
console.log("Node PPTX (no Shiki):", { bytes: nodeNoShikiPptx.bytes.length, sha256: nodeNoShikiHash });
console.log("Node PPTX (with Shiki):", { bytes: nodeShikiLen, sha256: nodeShikiHash });

// 3. Real Chromium Web Worker test (100% offline: external requests aborted)
console.log("=== 3. CHROMIUM WEB WORKER TEST (100% OFFLINE) ===");
const serveDir = fullSplit.ok ? join(OUT_DIR, "dist-full-split") : join(OUT_DIR, "dist-no-shiki");
const workerJs = `
import { compileAll } from "./entry.js";
self.onmessage = async (ev) => {
  try {
    const out = await compileAll(ev.data);
    self.postMessage({ ok: true, out });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.stack ? err.stack : err) });
  }
};
`;
writeFileSync(join(serveDir, "worker.js"), workerJs, "utf8");
writeFileSync(join(serveDir, "index.html"), `<!doctype html><html><body><script>
window.__runWorker = (payload) => new Promise((resolve) => {
  const w = new Worker("./worker.js", { type: "module" });
  w.onmessage = (e) => { w.terminate(); resolve(e.data); };
  w.onerror = (e) => { w.terminate(); resolve({ ok: false, error: e.message || String(e) }); };
  w.postMessage(payload);
});
window.__checkFonts = async () => {
  await document.fonts.ready;
  return {
    vazirmatn: document.fonts.check("16px Vazirmatn"),
    sora: document.fonts.check("16px Sora"),
    jetbrainsMono: document.fonts.check("16px 'JetBrains Mono'"),
    courierNew: document.fonts.check("16px 'Courier New'"),
  };
};
</script></body></html>`, "utf8");

const mime = (p) => p.endsWith(".html") ? "text/html" : p.endsWith(".js") || p.endsWith(".mjs") ? "text/javascript" : p.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
const staticAssets = new Map();
for (const entry of readdirSync(serveDir, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const fullPath = join(serveDir, entry.name);
  staticAssets.set(`/${entry.name}`, { contentType: mime(entry.name), body: readFileSync(fullPath) });
}
const server = createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const asset = staticAssets.get(urlPath === "/" ? "/index.html" : urlPath);
  if (!asset) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": asset.contentType });
  res.end(asset.body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const browser = await chromium.launch({ headless: true });
const blockedUrls = [];
const pageErrors = [];
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(`http://127.0.0.1:${port}/`) || url.startsWith("data:") || url.startsWith("blob:")) {
      route.continue();
    } else {
      blockedUrls.push(url);
      route.abort();
    }
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  const fontStatus = await page.evaluate(() => window.__checkFonts());
  console.log("Browser local font check:", fontStatus);

  const workerNoShiki = await page.evaluate(
    (payload) => window.__runWorker(payload),
    { markdown: FIXTURE_MD, vfiles: VIRTUAL_FILES, pngBytes: Array.from(TINY_PNG_BYTES), useShiki: false },
  );
  if (workerNoShiki.ok) {
    const out = workerNoShiki.out;
    const browserHash = createHash("sha256").update(Uint8Array.from(out.pptxBytes)).digest("hex");
    console.log("Worker (no Shiki):", JSON.stringify({
      ...out,
      pptxBytes: undefined,
      pptxSha256: browserHash,
      exactMatchWithNode: browserHash === nodeNoShikiHash,
    }, null, 2));
  } else {
    console.log("Worker (no Shiki) FAILED:", workerNoShiki.error);
  }

  const workerWithShiki = await page.evaluate(
    (payload) => window.__runWorker(payload),
    { markdown: FIXTURE_MD, vfiles: VIRTUAL_FILES, pngBytes: Array.from(TINY_PNG_BYTES), useShiki: fullSplit.ok },
  );
  if (workerWithShiki.ok) {
    const out = workerWithShiki.out;
    const browserHash = createHash("sha256").update(Uint8Array.from(out.pptxBytes)).digest("hex");
    console.log("Worker (with Shiki):", JSON.stringify({
      ...out,
      pptxBytes: undefined,
      pptxSha256: browserHash,
      exactMatchWithNode: browserHash === nodeShikiHash,
    }, null, 2));
  } else {
    console.log("Worker (with Shiki) FAILED:", workerWithShiki.error);
  }

  console.log("Blocked external URLs:", blockedUrls);
  console.log("Page errors:", pageErrors);
} finally {
  await browser.close();
  server.close();
}
