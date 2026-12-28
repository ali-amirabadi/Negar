import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck } from "@negar/core";
import { renderHtml } from "@negar/html";
import { highlightDeckCode, renderPptx, validateOoxmlBuffer } from "@negar/pptx";
import { lightTheme } from "@negar/themes";
import { describe, expect, it } from "vitest";

const CODE_STEPS_DECK = `---
title: گام‌های کد
lang: fa
digits: persian
---

## مرتب‌سازی ادغامی

\`\`\`java {steps="1|2-3|4" callout="1: محاسبه نقطه میانی|4: هزینه ادغام O(n)"}
int mid = (lo + hi) / 2;
sort(a, lo, mid);
sort(a, mid + 1, hi);
merge(a, lo, mid, hi);
\`\`\`
`;

describe("P3-1a code steps and Persian callouts", () => {
  it("parses valid steps/callouts and reports NEG-CODE-001 on invalid or out-of-range lines", () => {
    const ok = parseDeck(CODE_STEPS_DECK, { file: "steps.md" });
    expect(ok.diagnostics.filter((d) => d.severity === "error")).toHaveLength(0);
    const codeEl = ok.slides[0]?.elements.find((e) => e.kind === "code");
    expect(codeEl?.kind).toBe("code");
    if (codeEl?.kind !== "code") return;
    expect(codeEl.steps).toEqual([[1], [2, 3], [4]]);
    expect(codeEl.callouts).toHaveLength(2);
    expect(codeEl.callouts?.[0]?.stepIndex).toBe(0);
    expect(codeEl.callouts?.[1]?.stepIndex).toBe(2);
    // 3 click steps + 2 'with' callout reveals
    const steps = ok.slides[0]?.animations ?? [];
    expect(steps.filter((s) => s.trigger === "click")).toHaveLength(3);
    expect(steps.filter((s) => s.trigger === "with")).toHaveLength(2);

    const bad = parseDeck(`\`\`\`js {steps="1|9" callout="bad|7: متن"}\nconst x = 1;\n\`\`\``, {
      file: "bad.md",
    });
    const codes = bad.diagnostics.filter((d) => d.code === "NEG-CODE-001");
    expect(codes.length).toBeGreaterThanOrEqual(2);

    const edgeBad = parseDeck(
      [
        '# عنوان {steps="1"}',
        "",
        '```js {steps="1|" callout="1: "}',
        "const a = 1;",
        "```",
        "",
        '```js {steps="abc"}',
        "const b = 2;",
        "```",
        "",
        '```js {callout="0: صفر"}',
        "const c = 3;",
        "```",
        "",
        '```js {callout="1: توضیح تکی با ي و ك و <<مثال>>"}',
        "const y = 4; // ي ك",
        "```",
      ].join("\n"),
      { file: "edges.md" },
    );
    expect(edgeBad.diagnostics.some((d) => d.code === "NEG-PARSE-005")).toBe(true);
    expect(
      edgeBad.diagnostics.filter((d) => d.code === "NEG-CODE-001").length,
    ).toBeGreaterThanOrEqual(3);
    const bidiEdges = applyBidiToDeck(edgeBad);
    const lastCode = bidiEdges.slides[0]?.elements.filter((e) => e.kind === "code").at(-1);
    expect(lastCode?.kind).toBe("code");
    if (lastCode?.kind === "code") {
      // Code text itself must stay untouched; callout prose gets Persian normalization.
      expect(lastCode.code).toContain("ي ك");
      expect(lastCode.callouts?.[0]?.text).toContain("ی و ک");
      expect(lastCode.callouts?.[0]?.text).toContain("«مثال»");
    }
    const clickAnims = (edgeBad.slides[0]?.animations ?? []).filter((a) => a.trigger === "click");
    expect(clickAnims.length).toBeGreaterThanOrEqual(1);
  });

  it("renders valid OOXML step highlight groups, editable callout shapes, and matching HTML click schedule", async () => {
    const parsed = parseDeck(CODE_STEPS_DECK, { file: "steps.md" });
    const bidi = applyBidiToDeck(parsed);
    const ir = await highlightDeckCode(layoutDeck(bidi, { theme: lightTheme }));
    const pptx = renderPptx(ir);
    const check = validateOoxmlBuffer(pptx, "steps.pptx");
    expect(check.ok, check.errors.join("\n")).toBe(true);
    expect(check.stats.clickEffectCount).toBe(3);
    expect(check.stats.withEffectCount).toBe(2);

    const html = renderHtml(ir, { codeFont: lightTheme.typography.codeFont });
    expect(html).toContain("negar-code-step-band");
    expect(html).toContain("negar-code-callout");
    expect(html).toContain("محاسبه نقطه میانی");
    expect(html).toContain("O(n)");
  });
});
