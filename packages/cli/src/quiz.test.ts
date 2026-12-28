import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck } from "@negar/core";
import { renderHtml } from "@negar/html";
import { renderPptx, validateOoxmlBuffer } from "@negar/pptx";
import { lightTheme } from "@negar/themes";
import { describe, expect, it } from "vitest";

const QUIZ_DECK = `---
title: آزمون
lang: fa
digits: persian
---

## سؤال خط لوله

::: quiz
question: حداکثر شتاب‌گیری نظری در خط لوله ۵ مرحله‌ای چیست؟
- الف) ۲ برابر
- ب) ۵ برابر
- ج) ۱۰ برابر
answer: ب
explanation: در حالت ایده‌آل بدون توقف، شتاب‌گیری به تعداد مراحل (۵) میل می‌کند.
:::
`;

describe("P3-1c quiz slide end-to-end (PPTX + HTML)", () => {
  it("renders valid OOXML with click-revealed native shapes and matching HTML reveal schedule", () => {
    const parsed = parseDeck(QUIZ_DECK, { file: "quiz.md" });
    const bidi = applyBidiToDeck(parsed);
    const ir = layoutDeck(bidi, { theme: lightTheme });
    expect(ir.slides[0]?.layout).toBe("quiz");

    const pptx = renderPptx(ir);
    const check = validateOoxmlBuffer(pptx, "quiz.pptx");
    expect(check.ok, check.errors.join("\n")).toBe(true);
    expect(check.stats.clickEffectCount).toBe(1);
    expect(check.stats.withEffectCount).toBe(2);

    const html = renderHtml(ir, { codeFont: lightTheme.typography.codeFont });
    expect(html).toContain('data-layout="quiz"');
    expect(html).toContain("پاسخ صحیح");
    expect(html).toContain('data-anim-state="hidden"');
  });
});
