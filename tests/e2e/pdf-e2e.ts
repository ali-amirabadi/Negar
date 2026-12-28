import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { exportPdfFromHtml } from "../../packages/cli/dist/index.js";

function countPdfPages(bytes: Uint8Array): number {
  const latin = Buffer.from(bytes).toString("latin1");
  // Match `/Type /Page` (excluding `/Type /Pages`).
  const matches = latin.match(/\/Type\s*\/Page(?![sA-Za-z])/g);
  return matches ? matches.length : 0;
}

function assertValidPdf(bytes: Uint8Array, expectedPages: number, label: string): void {
  assert.ok(bytes.byteLength > 1000, `${label}: PDF unexpectedly small (${bytes.byteLength} B)`);
  const header = Buffer.from(bytes.subarray(0, 7)).toString("ascii");
  assert.ok(header.startsWith("%PDF-1."), `${label}: invalid PDF header '${header}'`);
  const pages = countPdfPages(bytes);
  assert.equal(
    pages,
    expectedPages,
    `${label}: expected ${expectedPages} PDF page(s), got ${pages}`,
  );
}

const tempDir = mkdtempSync(join(tmpdir(), "negar-pdf-e2e-"));
try {
  const cliEntry = resolve(process.cwd(), "packages/cli/dist/cli.js");
  const sampleMd = resolve(process.cwd(), "examples/p2-1-math-sample.md");
  const outDir = join(tempDir, "خروجی پی‌دی‌اف نمونه");
  mkdirSync(outDir, { recursive: true });

  // 1) Default PDF export (1 page per slide) via real compiled CLI binary + Persian spaced path.
  const defaultRun = spawnSync(
    process.execPath,
    [cliEntry, "build", sampleMd, "--to", "pdf", "--out", outDir, "--no-highlight"],
    { encoding: "utf8" },
  );
  assert.equal(
    defaultRun.status,
    0,
    `CLI default PDF failed: ${defaultRun.stderr}\n${defaultRun.stdout}`,
  );
  const defaultPdfPath = join(outDir, "p2-1-math-sample.pdf");
  assert.ok(existsSync(defaultPdfPath), "Expected p2-1-math-sample.pdf to exist");
  const defaultBytes = readFileSync(defaultPdfPath);
  assertValidPdf(defaultBytes, 5, "p2-1-math-sample.pdf");

  // 2) Step-by-step PDF export (`--pdf-steps`):
  //    Slide 1: 0 click groups -> 1 page
  //    Slide 2: 2 click groups -> 3 pages (0, 1, 2)
  //    Slide 3: 1 click group  -> 2 pages (0, 1)
  //    Slide 4: 2 click groups -> 3 pages (0, 1, 2)
  //    Slide 5: 1 click group  -> 2 pages (0, 1)
  //    Total = 1 + 3 + 2 + 3 + 2 = 11 pages
  const stepsOutDir = join(tempDir, "خروجی مرحله‌ای");
  const stepsRun = spawnSync(
    process.execPath,
    [
      cliEntry,
      "build",
      sampleMd,
      "--to",
      "pdf",
      "--pdf-steps",
      "--out",
      stepsOutDir,
      "--no-highlight",
    ],
    { encoding: "utf8" },
  );
  assert.equal(
    stepsRun.status,
    0,
    `CLI --pdf-steps failed: ${stepsRun.stderr}\n${stepsRun.stdout}`,
  );
  const stepsPdfPath = join(stepsOutDir, "p2-1-math-sample.pdf");
  assert.ok(existsSync(stepsPdfPath), "Expected step-mode PDF to exist");
  const stepsBytes = readFileSync(stepsPdfPath);
  assertValidPdf(stepsBytes, 11, "p2-1-math-sample-steps.pdf");

  // 3) Offline security check: external network requests must be aborted with NEG-PDF-002.
  const evilHtml = `<!doctype html><html><body><div class="negar-slide"><img src="https://example.invalid/tracker.png"/></div></body></html>`;
  const evilRes = await exportPdfFromHtml(evilHtml, {
    widthIn: 13.333,
    heightIn: 7.5,
    file: "evil.md",
  });
  assert.equal(evilRes.ok, false, "External request inside HTML must fail offline PDF export");
  if (!evilRes.ok) {
    assert.equal(evilRes.diagnostic.code, "NEG-PDF-002");
  }

  // 4) Also confirm spaced Persian input file works cleanly.
  const persianMd = join(outDir, "ارائه با فرمول.md");
  writeFileSync(
    persianMd,
    `## سلام\n\nفرمول $\\sum_{i=1}^n i = \\frac{n(n+1)}{2}$ و قیمت $5 تا $10\n`,
    "utf8",
  );
  const persianRun = spawnSync(
    process.execPath,
    [cliEntry, "build", persianMd, "--to", "pdf", "--out", outDir, "--no-highlight"],
    { encoding: "utf8" },
  );
  assert.equal(persianRun.status, 0, `Persian path PDF failed: ${persianRun.stderr}`);
  assertValidPdf(readFileSync(join(outDir, "ارائه با فرمول.pdf")), 1, "ارائه با فرمول.pdf");

  // 5) P2-4 PDF internal TOC link annotations check.
  const p24Md = resolve(process.cwd(), "examples/p2-4-layouts-sample.md");
  const p24OutDir = join(tempDir, "خروجی لینک‌دار");
  const p24Run = spawnSync(
    process.execPath,
    [cliEntry, "build", p24Md, "--to", "pdf", "--out", p24OutDir, "--no-highlight"],
    { encoding: "utf8" },
  );
  assert.equal(p24Run.status, 0, `P2-4 PDF failed: ${p24Run.stderr}\n${p24Run.stdout}`);
  const p24PdfBytes = readFileSync(join(p24OutDir, "p2-4-layouts-sample.pdf"));
  assertValidPdf(p24PdfBytes, 11, "p2-4-layouts-sample.pdf");
  const linkCount = (
    Buffer.from(p24PdfBytes)
      .toString("latin1")
      .match(/\/Subtype\s*\/Link/g) ?? []
  ).length;
  assert.ok(linkCount >= 9, `Expected >= 9 internal TOC link annotations, got ${linkCount}`);

  console.log(
    `PDF E2E OK: default=${countPdfPages(defaultBytes)} pages (${defaultBytes.byteLength} B), steps=${countPdfPages(stepsBytes)} pages (${stepsBytes.byteLength} B), p24Links=${linkCount}, offline blocking & Persian paths verified.`,
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
