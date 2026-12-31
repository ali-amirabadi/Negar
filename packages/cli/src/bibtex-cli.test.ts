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

describe("P3-2d BibTeX end-to-end (PPTX + HTML)", () => {
  it("resolves [@key] citations and appends a linked References slide in PPTX and HTML", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-bib-"));
    tempDirs.push(dir);
    writeFileSync(
      join(dir, "refs.bib"),
      `@book{patterson2020,
  author = {David Patterson and John Hennessy},
  title = {Computer Organization and Design},
  publisher = {Morgan Kaufmann},
  year = {2020},
}
@article{amdahl1967,
  author = {Gene Amdahl},
  title = {Validity of the Single Processor Approach},
  journal = {AFIPS Conference Proceedings},
  year = {1967},
}
`,
      "utf8",
    );
    const deckPath = join(dir, "deck.md");
    writeFileSync(
      deckPath,
      [
        "---",
        "title: معماری کامپیوتر",
        "lang: fa",
        "bibliography: ./refs.bib",
        "citationStyle: ieee",
        "---",
        "",
        "## قانون آمدال",
        "بر اساس [@amdahl1967] و مرجع [@patterson2020] بهبود سرعت محدود است.",
      ].join("\n"),
      "utf8",
    );

    const res = await buildDeck(deckPath, {
      formats: ["pptx", "html"],
      outDir: dir,
      noHighlight: true,
    });
    expect(res.hasErrors).toBe(false);
    const pptxOut = res.outputs.find((o) => o.format === "pptx");
    const htmlOut = res.outputs.find((o) => o.format === "html");
    expect(pptxOut && htmlOut).toBeTruthy();

    const validation = validateOoxmlBuffer(readFileSync(pptxOut?.path ?? ""), pptxOut?.path ?? "");
    expect(validation.ok).toBe(true);
    expect(validation.stats.slideCount).toBe(2);

    const html = readFileSync(htmlOut?.path ?? "", "utf8");
    expect(html).toContain("مراجع");
    expect(html).toContain("data-goto-slide");
    expect(html).toContain("Computer Organization and Design");
    expect(html).toContain("Validity of the Single Processor Approach");
  });
});
