import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

import { LRI, PDI } from "@negar/bidi";
import { validateOoxmlBuffer } from "@negar/pptx";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildDeck,
  findExternalResourceUrls,
  findSystemBrowser,
  fixArabicCharsOutsideProtected,
  formatDiagnostic,
  isPathInsideRoot,
  lintDeck,
  parseFormatsFlag,
  scaffoldNewDeck,
} from "./index.ts";

const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("@negar/cli", () => {
  it("builds PPTX and offline HTML from paths containing spaces and Persian characters (including @include and local PNG)", async () => {
    const base = makeTempDir("negar-cli-");
    const deckDir = join(base, "ارائه نمونه درس اول");
    const includeDir = join(deckDir, "بخش دوم");
    const assetDir = join(deckDir, "شکل نمونه");
    const outDir = join(base, "خروجی نهایی ارائه");
    mkdirSync(includeDir, { recursive: true });
    mkdirSync(assetDir, { recursive: true });

    writeFileSync(join(assetDir, "نمودار.png"), TINY_PNG);
    writeFileSync(
      join(includeDir, "نکات تکمیلی.md"),
      "## نکات تکمیلی\n\nساختار std::vector<int> و زمان O(n log n)\n",
      "utf8",
    );

    const inputFile = join(deckDir, "اسلاید مرتب‌سازی.md");
    writeFileSync(
      inputFile,
      `---
title: مرتب‌سازی ادغامی
lang: fa
digits: persian
theme: negar-dark
transition: fade
---

# مرتب‌سازی ادغامی {.title-slide}

درس ساختمان داده

---

@include "./بخش دوم/نکات تکمیلی.md"

![نمودار](<./شکل نمونه/نمودار.png>)

\`\`\`java {anim=fade-up click}
int mid = (lo + hi) / 2; // محاسبه‌ی میانه
\`\`\`
`,
      "utf8",
    );

    const res = await buildDeck(inputFile, { outDir, formats: ["pptx", "html"] });
    expect(res.hasErrors).toBe(false);
    expect(res.outputs).toHaveLength(2);

    const pptxOut = join(outDir, "اسلاید مرتب‌سازی.pptx");
    const htmlOut = join(outDir, "اسلاید مرتب‌سازی.html");
    expect(existsSync(pptxOut)).toBe(true);
    expect(existsSync(htmlOut)).toBe(true);

    const pptxCheck = validateOoxmlBuffer(readFileSync(pptxOut), "persian-path.pptx");
    expect(pptxCheck.ok).toBe(true);

    const htmlContent = readFileSync(htmlOut, "utf8");
    expect(htmlContent).toContain(`${LRI}std::vector&lt;int&gt;${PDI}`);
    expect(htmlContent).toContain("data:image/png;base64,");
    expect(htmlContent).toContain("#0F0E1A");
  }, 30_000);

  it("runs the compiled CLI binary via async subprocess with spaced Persian arguments", async () => {
    const cliEntry = resolve(process.cwd(), "packages/cli/dist/cli.js");
    if (!existsSync(cliEntry)) return;

    const base = makeTempDir("negar-cli-sub-");
    const deckDir = join(base, "ارائه زیرفرآیند");
    const subOutDir = join(base, "خروجی زیرفرآیند");
    mkdirSync(deckDir, { recursive: true });
    const inputFile = join(deckDir, "اسلاید مرتب‌سازی.md");
    writeFileSync(
      inputFile,
      "---\ntitle: تست\nlang: fa\n---\n\n# عنوان نمونه\n\nساختار std::vector<int>\n",
      "utf8",
    );

    await execFileAsync(
      process.execPath,
      [cliEntry, "build", inputFile, "--to", "pptx,html", "--out", subOutDir, "--no-highlight"],
      { encoding: "utf8", timeout: 25_000, windowsHide: true },
    );
    expect(existsSync(join(subOutDir, "اسلاید مرتب‌سازی.pptx"))).toBe(true);
    expect(existsSync(join(subOutDir, "اسلاید مرتب‌سازی.html"))).toBe(true);
  }, 30_000);

  it("blocks path traversal and escaping directory symlinks/junctions for @include and images", async () => {
    const base = makeTempDir("negar-sec-");
    const outsideDir = join(base, "outside");
    const rootDir = join(base, "deck");
    mkdirSync(outsideDir, { recursive: true });
    mkdirSync(rootDir, { recursive: true });
    writeFileSync(join(outsideDir, "secret.md"), "# Secret\n", "utf8");
    writeFileSync(join(outsideDir, "secret.png"), TINY_PNG);

    const linkPath = join(rootDir, "linked-outside");
    symlinkSync(outsideDir, linkPath, process.platform === "win32" ? "junction" : "dir");

    const entry = join(rootDir, "slides.md");
    writeFileSync(
      entry,
      `@include ../outside/secret.md

---

@include ./linked-outside/secret.md

---

![escape](./linked-outside/secret.png)

![missing](./missing.png)
`,
      "utf8",
    );

    const res = await buildDeck(entry, { noHighlight: true });
    expect(res.hasErrors).toBe(true);
    expect(res.diagnostics.some((d) => d.code === "NEG-INCLUDE-001")).toBe(true);
    expect(res.diagnostics.some((d) => d.code === "NEG-INCLUDE-002")).toBe(true);
    expect(res.diagnostics.some((d) => d.code === "NEG-ASSET-001")).toBe(true);
    expect(isPathInsideRoot(join(rootDir, "a.md"), rootDir)).toBe(true);
    expect(isPathInsideRoot(join(outsideDir, "secret.md"), rootDir)).toBe(false);
  });

  it("detects Arabic Yeh/Kaf only in prose and preserves code, math, frontmatter, and URLs on lint --fix", () => {
    const dir = makeTempDir("negar-lint-");
    const file = join(dir, "متن عربی.md");
    const raw = `---
title: كتاب
---

سلام كتاب و يادداشت \`كتاب\` و $ك+ي$ و [لینک](https://example.com/كتاب) و https://example.org/ي

\`\`\`java
String s = "كتاب"; // يادداشت
\`\`\`
`;
    writeFileSync(file, raw, "utf8");

    const dryRun = lintDeck(file, { fix: false });
    expect(dryRun.fixed).toBe(false);
    expect(dryRun.changeCount).toBe(2);
    expect(readFileSync(file, "utf8")).toBe(raw);
    expect(dryRun.diagnostics.some((d) => d.code === "NEG-LINT-001")).toBe(true);

    const fixedRun = lintDeck(file, { fix: true });
    expect(fixedRun.fixed).toBe(true);
    expect(fixedRun.changeCount).toBe(2);
    const updated = readFileSync(file, "utf8");
    expect(updated).toContain("title: كتاب");
    expect(updated).toContain(
      "سلام کتاب و یادداشت `كتاب` و $ك+ي$ و [لینک](https://example.com/كتاب) و https://example.org/ي",
    );
    expect(updated).toContain('String s = "كتاب"; // يادداشت');

    const cleanHelper = fixArabicCharsOutsideProtected("متن سالم", "clean.md");
    expect(cleanHelper.changeCount).toBe(0);
  });

  it("scaffolds starter decks safely and refuses to overwrite existing files", () => {
    const dir = join(makeTempDir("negar-new-"), "پوشه نمونه درس");
    const first = scaffoldNewDeck(dir, "lecture");
    expect(first.ok).toBe(true);
    expect(first.path && existsSync(first.path)).toBe(true);
    expect(readFileSync(first.path ?? "", "utf8")).toContain("مرتب‌سازی ادغامی");

    const second = scaffoldNewDeck(dir, "default");
    expect(second.ok).toBe(false);
    expect(second.error).toContain("already exists");
  });

  it("builds a 30-slide deck under the 3s Phase 1 budget and reports invalid inputs/themes/formats", async () => {
    const dir = makeTempDir("negar-bench-");
    const slides = Array.from(
      { length: 30 },
      (_, i) =>
        `## اسلاید ${i + 1}\n\n- نکته اول\n- پیچیدگی O(n log n)\n\n\`\`\`java\nint x = ${i}; // مقدار\n\`\`\``,
    ).join("\n\n---\n\n");
    const file = join(dir, "deck30.md");
    writeFileSync(file, slides, "utf8");

    const res = await buildDeck(file, { outDir: join(dir, "out"), noHighlight: true });
    expect(res.hasErrors).toBe(false);
    expect(res.outputs).toHaveLength(2);
    expect(res.elapsedMs).toBeLessThan(3000);

    const missing = await buildDeck(join(dir, "nope.md"));
    expect(missing.hasErrors).toBe(true);
    const firstMissing = missing.diagnostics[0];
    expect(firstMissing?.code).toBe("NEG-CLI-001");
    expect(firstMissing ? formatDiagnostic(firstMissing) : "").toContain("NEG-CLI-001");

    const badTheme = await buildDeck(file, { themeId: "nonexistent" });
    expect(badTheme.hasErrors).toBe(true);
    expect(badTheme.diagnostics.some((d) => d.code === "NEG-THEME-002")).toBe(true);

    expect(parseFormatsFlag(undefined)).toEqual(["pptx", "html"]);
    expect(parseFormatsFlag("html,pptx,pptx")).toEqual(["html", "pptx"]);
    expect(parseFormatsFlag("pdf")).toEqual(["pdf"]);
    expect(parseFormatsFlag("pptx,html,pdf")).toEqual(["pptx", "html", "pdf"]);
    expect(parseFormatsFlag("docx")).toBeNull();
  });

  it("exports PDF via injected exporter, forwards --pdf-steps, handles Persian paths, and aborts writes on error", async () => {
    const dir = makeTempDir("negar-pdf-");
    const outDir = join(dir, "خروجی پی‌دی‌اف");
    const file = join(dir, "اسلاید ریاضی.md");
    writeFileSync(file, `## آزمون PDF\n\nفرمول $\\frac{a+b}{c-d}$ و متن ساده $5 تا $10\n`, "utf8");

    const calls: Array<{ steps: boolean; widthIn: number; heightIn: number; htmlLen: number }> = [];
    const okRes = await buildDeck(file, {
      outDir,
      formats: ["html", "pdf"],
      pdfSteps: true,
      noHighlight: true,
      pdfExporter: async (html, opts) => {
        calls.push({
          steps: Boolean(opts.steps),
          widthIn: opts.widthIn,
          heightIn: opts.heightIn,
          htmlLen: html.length,
        });
        return { ok: true, bytes: Buffer.from("%PDF-1.4\n%test\n"), pageCount: 1 };
      },
    });
    expect(okRes.hasErrors).toBe(false);
    expect(okRes.outputs.map((o) => o.format)).toEqual(["html", "pdf"]);
    expect(existsSync(join(outDir, "اسلاید ریاضی.pdf"))).toBe(true);
    expect(calls[0]?.steps).toBe(true);
    expect(calls[0]?.widthIn).toBeCloseTo(13.333, 2);
    expect(calls[0]?.htmlLen).toBeGreaterThan(100);

    // Exporter failure must abort ALL writes (no partial HTML written).
    const failOutDir = join(dir, "خروجی خطا");
    const failRes = await buildDeck(file, {
      outDir: failOutDir,
      formats: ["html", "pdf"],
      noHighlight: true,
      pdfExporter: async () => ({
        ok: false,
        diagnostic: {
          code: "NEG-PDF-001",
          severity: "error",
          message: "Simulated Chromium missing",
          location: { file: "اسلاید ریاضی.md", line: 1, column: 1 },
          suggestion: "Install Chromium.",
        },
      }),
    });
    expect(failRes.hasErrors).toBe(true);
    expect(failRes.diagnostics.some((d) => d.code === "NEG-PDF-001")).toBe(true);
    expect(existsSync(join(failOutDir, "اسلاید ریاضی.html"))).toBe(false);
    expect(existsSync(join(failOutDir, "اسلاید ریاضی.pdf"))).toBe(false);

    // Invalid LaTeX in PPTX skips PDF export cleanly.
    const badMathFile = join(dir, "bad-math.md");
    writeFileSync(badMathFile, `## بد\n\n$$\\frac{1$$\n`, "utf8");
    let pdfCalled = false;
    const badMathRes = await buildDeck(badMathFile, {
      outDir: failOutDir,
      formats: ["pptx", "pdf"],
      noHighlight: true,
      pdfExporter: async () => {
        pdfCalled = true;
        return { ok: true, bytes: Buffer.from("%PDF-1.4\n"), pageCount: 1 };
      },
    });
    expect(badMathRes.hasErrors).toBe(true);
    expect(badMathRes.diagnostics.some((d) => d.code === "NEG-MATH-001")).toBe(true);
    expect(pdfCalled).toBe(false);

    // Offline external URL pre-check & system browser discovery helpers.
    expect(findExternalResourceUrls('<img src="https://example.com/x.png">')).toHaveLength(1);
    expect(findExternalResourceUrls('<img src="data:image/png;base64,AA==">')).toEqual([]);
    const sysBrowser = findSystemBrowser();
    expect(sysBrowser === null || typeof sysBrowser === "string").toBe(true);
  });
});
