import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_ID, getTemplate, listTemplates, templates } from "./index.ts";

describe("@negar/themes academic templates", () => {
  it("exposes default, lecture, thesis-defense, paper-presentation, and lab-report safely", () => {
    const list = listTemplates();
    const ids = list.map((t) => t.id);
    expect(ids).toEqual([
      "default",
      "lecture",
      "thesis-defense",
      "paper-presentation",
      "lab-report",
    ]);
    expect(DEFAULT_TEMPLATE_ID).toBe("default");
    expect(getTemplate("thesis-defense")?.category).toBe("academic");
    expect(getTemplate("paper-presentation")?.recommendedTheme).toBe("negar-dark");
    expect(getTemplate("lab-report")?.markdown).toContain("```python");
    expect(getTemplate("__proto__")).toBeUndefined();
    expect(getTemplate("toString")).toBeUndefined();
    expect(getTemplate("nonexistent")).toBeUndefined();
    expect(Object.keys(templates)).toEqual(ids);
    for (const tpl of list) {
      expect(tpl.markdown.startsWith("---\n")).toBe(true);
      expect(tpl.nameFa.length).toBeGreaterThan(2);
      expect(tpl.markdown).not.toMatch(/https?:\/\//i);
    }
  });
});
