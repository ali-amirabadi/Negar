import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateOoxmlBuffer } from "@negar/pptx";
import { describe, expect, it } from "vitest";
import { buildDeck } from "./index.ts";

describe("CLI Stage 3 end-to-end build", () => {
  it("builds morph, ::: memory, and ::: algorithm decks to valid PPTX and offline HTML", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-stage3-cli-"));
    try {
      const input = join(dir, "deck.md");
      const outDir = join(dir, "out");
      writeFileSync(
        input,
        `---
title: "تست مرحله ۳"
lang: fa
digits: persian
---

# گام یک {morph=hero}

---

## گام دو {transition=morph morph=hero}

::: memory
title: حافظه
stack:
  - p = ptr:arr
heap:
  - id: arr
    label: آرایه
    cells: [1, 2, 3]
    highlight: [1]
:::

---

::: algorithm mergesort
title: مرتب‌سازی ادغامی
input: [8, 3, 5, 1]
:::

---

::: algorithm bfs
title: پیمایش عرضی
start: S
edges:
  - S -> A, B
  - A -> C
:::
`,
        "utf8",
      );

      const res = await buildDeck(input, { outDir, formats: ["pptx", "html"] });
      expect(res.hasErrors, res.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n")).toBe(
        false,
      );

      const pptxPath = res.outputs.find((o) => o.format === "pptx")?.path;
      const htmlPath = res.outputs.find((o) => o.format === "html")?.path;
      expect(pptxPath).toBeTruthy();
      expect(htmlPath).toBeTruthy();

      const pptxBytes = readFileSync(pptxPath ?? "");
      const val = validateOoxmlBuffer(pptxBytes, "deck.pptx");
      expect(val.ok, val.errors.join("\n")).toBe(true);
      expect(val.stats.slideCount).toBe(4);
      expect(val.stats.clickEffectCount).toBeGreaterThanOrEqual(4);

      const html = readFileSync(htmlPath ?? "", "utf8");
      expect(html).toContain('data-transition="morph"');
      expect(html).toContain('data-morph-id="hero"');
      expect(html).toContain("پشته (Stack)");
      expect(html).toContain('data-algo="mergesort"');
      expect(html).toContain('data-algo="bfs"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
