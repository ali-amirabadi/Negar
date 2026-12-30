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

describe("CLI Mermaid build", () => {
  it("builds valid PPTX and offline HTML from flowchart + sequenceDiagram", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-mermaid-"));
    tempDirs.push(dir);
    const input = join(dir, "deck.md");
    const outDir = join(dir, "out");
    writeFileSync(
      input,
      [
        "---",
        "title: تست نمودار",
        "lang: fa",
        "dir: rtl",
        "---",
        "## فلوچارت",
        "",
        "```mermaid",
        "flowchart TD",
        '    A["ورودی"] --> B{"معتبر؟"}',
        '    B -->|"بله"| C(("تایید"))',
        "```",
        "",
        "---",
        "",
        "## توالی",
        "",
        "::: mermaid",
        "sequenceDiagram",
        "    participant A as کلاینت",
        "    participant B as سرور",
        "    A->>B: ارسال",
        "    B-->>A: پاسخ",
        ":::",
      ].join("\n"),
      "utf8",
    );

    const res = await buildDeck(input, { formats: ["pptx", "html"], outDir });
    expect(res.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const pptxPath = res.outputs.find((o) => o.format === "pptx")?.path;
    const htmlPath = res.outputs.find((o) => o.format === "html")?.path;
    expect(pptxPath).toBeDefined();
    expect(htmlPath).toBeDefined();
    if (!pptxPath || !htmlPath) throw new Error("Missing output paths");

    const check = validateOoxmlBuffer(new Uint8Array(readFileSync(pptxPath)), "deck.pptx");
    expect(check.ok).toBe(true);
    const html = readFileSync(htmlPath, "utf8");
    expect(html).toContain('class="negar-diagram"');
  });
});
