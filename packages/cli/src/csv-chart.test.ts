import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateOoxmlBuffer } from "@negar/pptx";
import { afterEach, describe, expect, it } from "vitest";
import { buildDeck } from "./pipeline.ts";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("CSV charts end-to-end (PPTX + HTML)", () => {
  it("compiles bar, line, and pie charts into valid OOXML PPTX and offline SVG HTML", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-chart-"));
    tempDirs.push(dir);
    writeFileSync(
      join(dir, "bench.csv"),
      "\uFEFFروش,تأخیر,حافظه\nL1,4,32\nL2,12,256\nL3,45,8192\nRAM,180,32768\n",
      "utf8",
    );
    const deckPath = join(dir, "deck.md");
    writeFileSync(
      deckPath,
      [
        "---",
        "title: حافظه‌ی نهان",
        "dir: rtl",
        "theme: negar-light",
        "---",
        "",
        "## نمودار ستونی",
        "::: chart",
        "type: bar",
        "title: تأخیر دسترسی (نانوثانیه)",
        "data: ./bench.csv",
        "x: روش",
        "y: تأخیر, حافظه",
        ":::",
        "",
        "---",
        "",
        "## نمودار خطی",
        "::: chart",
        "type: line",
        "title: روند تأخیر",
        "data: ./bench.csv",
        "x: روش",
        "y: تأخیر",
        ":::",
        "",
        "---",
        "",
        "## نمودار دایره‌ای",
        "::: chart",
        "type: pie",
        "title: سهم تأخیر",
        "data: ./bench.csv",
        "x: روش",
        "y: تأخیر",
        ":::",
      ].join("\n"),
      "utf8",
    );

    const res = await buildDeck(deckPath, {
      formats: ["pptx", "html"],
      outDir: dir,
      noHighlight: true,
    });
    expect(res.hasErrors).toBe(false);
    expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);

    const pptxOut = res.outputs.find((o) => o.format === "pptx");
    const htmlOut = res.outputs.find((o) => o.format === "html");
    expect(pptxOut).toBeDefined();
    expect(htmlOut).toBeDefined();

    const pptxBytes = readFileSync(pptxOut!.path);
    const validation = validateOoxmlBuffer(pptxBytes, pptxOut!.path);
    expect(validation.ok).toBe(true);
    expect(validation.errors).toEqual([]);
    expect(validation.stats.slideCount).toBe(3);

    const html = readFileSync(htmlOut!.path, "utf8");
    expect(html).toContain('class="negar-chart"');
    expect(html).toContain("<svg ");
    expect(html).toContain("<rect ");
    expect(html).toContain("<path ");
    expect(html).toContain("تأخیر دسترسی (نانوثانیه)");
  });
});
