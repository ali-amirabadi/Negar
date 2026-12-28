import { describe, expect, it } from "vitest";
import { parseDeck } from "./index.ts";

const ONLY_DECK = `## عنوان

متن مشترک

::: only slide
محتوای فقط اسلاید
:::

::: only handout
توضیح تکمیلی فقط جزوه
:::
`;

describe("P3-1d core parser: ::: only slide/handout", () => {
  it("keeps only matching mode blocks (defaulting to slide) and preserves shared content", () => {
    const slideRes = parseDeck(ONLY_DECK, { file: "only.md" });
    expect(slideRes.diagnostics.filter((d) => d.severity === "error")).toHaveLength(0);
    const slideText = JSON.stringify(slideRes.slides[0]?.elements);
    expect(slideText).toContain("متن مشترک");
    expect(slideText).toContain("محتوای فقط اسلاید");
    expect(slideText).not.toContain("توضیح تکمیلی فقط جزوه");

    const handoutRes = parseDeck(ONLY_DECK, { file: "only.md", mode: "handout" });
    expect(handoutRes.diagnostics.filter((d) => d.severity === "error")).toHaveLength(0);
    const handoutText = JSON.stringify(handoutRes.slides[0]?.elements);
    expect(handoutText).toContain("متن مشترک");
    expect(handoutText).toContain("توضیح تکمیلی فقط جزوه");
    expect(handoutText).not.toContain("محتوای فقط اسلاید");
  });

  it("emits NEG-PARSE-006 error on invalid ::: only argument", () => {
    const bad = parseDeck("::: only video\nمتن\n:::", { file: "bad.md" });
    expect(bad.diagnostics[0]?.code).toBe("NEG-PARSE-006");
  });
});
