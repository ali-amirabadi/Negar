import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDeck } from "./index.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("P3-1d CLI --mode slide|handout", () => {
  it("writes distinct -handout outputs when mode is handout", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-only-"));
    tempDirs.push(dir);
    const mdPath = join(dir, "lecture.md");
    writeFileSync(
      mdPath,
      [
        "---",
        "title: تست جزوه",
        "lang: fa",
        "---",
        "",
        "## اسلاید اول",
        "",
        "::: only slide",
        "نکته کوتاه کلاس",
        ":::",
        "",
        "::: only handout",
        "شرح کامل مخصوص جزوه",
        ":::",
      ].join("\n"),
      "utf8",
    );

    const slideBuilt = await buildDeck(mdPath, { formats: ["html"], outDir: dir, mode: "slide" });
    expect(slideBuilt.hasErrors).toBe(false);
    expect(slideBuilt.outputs[0]?.path).toContain("lecture.html");
    const slideHtml = readFileSync(slideBuilt.outputs[0]?.path ?? "", "utf8");
    expect(slideHtml).toContain("نکته کوتاه کلاس");
    expect(slideHtml).not.toContain("شرح کامل مخصوص جزوه");

    const handoutBuilt = await buildDeck(mdPath, {
      formats: ["html", "pptx"],
      outDir: dir,
      mode: "handout",
    });
    expect(handoutBuilt.hasErrors).toBe(false);
    const handoutHtmlPath = handoutBuilt.outputs.find((o) => o.format === "html")?.path ?? "";
    expect(handoutHtmlPath).toContain("lecture-handout.html");
    const handoutHtml = readFileSync(handoutHtmlPath, "utf8");
    expect(handoutHtml).toContain("شرح کامل مخصوص جزوه");
    expect(handoutHtml).not.toContain("نکته کوتاه کلاس");
  });
});
