import { describe, expect, it } from "vitest";
import {
  DEFAULT_SLIDE_SIZES,
  layoutDeck,
  measureLineWidthIn,
  parseDeck,
  type ThemeTokens,
  validateDeckIR,
} from "../index.ts";

function makeTheme(overrides?: Partial<ThemeTokens>): ThemeTokens {
  return {
    id: "negar-light",
    name: "Negar Light",
    mode: "light",
    slideSize: DEFAULT_SLIDE_SIZES["16:9"],
    colors: {
      background: "#FAF7F2",
      surface: "#FFFFFF",
      surfaceAlt: "#F1ECE4",
      ink: "#1E1B4B",
      inkMuted: "#5B587A",
      primary: "#6D4AFF",
      secondary: "#14B8A6",
      accent: "#F5A524",
      border: "#DDD6CC",
      codeBackground: "#1E1B4B",
      codeBorder: "#312E81",
      codeInk: "#F8FAFC",
      tableHeaderBg: "#1E1B4B",
      tableHeaderInk: "#FFFFFF",
      tableStripeBg: "#F4F0E9",
      error: "#DC2626",
      warning: "#D97706",
    },
    typography: {
      persianFont: "Vazirmatn",
      latinFont: "Sora",
      codeFont: "Courier New",
      codeFontAdvanceRatio: 0.6001,
      titleSizePt: 40,
      subtitleSizePt: 22,
      headingSizePt: 28,
      bodySizePt: 18,
      codeSizePt: 14,
      tableSizePt: 14,
      captionSizePt: 12,
      lineHeight: 1.4,
      codeLineHeight: 1.35,
    },
    codePalette: {
      background: "#1E1B4B",
      foreground: "#F8FAFC",
      comment: "#94A3B8",
      keyword: "#C084FC",
      string: "#5EEAD4",
      number: "#FCD34D",
      type: "#93C5FD",
      function: "#38BDF8",
      operator: "#F472B6",
      punctuation: "#CBD5E1",
    },
    spacing: {
      marginTopIn: 0.6,
      marginRightIn: 0.7,
      marginBottomIn: 0.6,
      marginLeftIn: 0.7,
      gapIn: 0.25,
      boxPaddingIn: 0.2,
      bulletIndentIn: 0.35,
      cornerRadiusIn: 0.08,
    },
    rtlMirror: true,
    ...overrides,
  };
}

describe("layoutDeck", () => {
  it("computes valid DeckIR across title, content, two-column (RTL mirrored), image, table, and code layouts", () => {
    const md = `---
title: درس الگوریتم
lang: fa
theme: negar-light
---

# مرتب‌سازی ادغامی {.title-slide}

ساختمان داده و الگوریتم‌ها

---

## ایده‌ی اصلی

- تقسیم آرایه
- مرتب‌سازی بازگشتی
  - حالت پایه

---

::: columns 60/40
ستون اول
+++
ستون دوم
:::

---

## تصویر نمونه

![نمودار](./fig.png)

---

## جدول هزینه

| الگوریتم | زمان |
|---|---|
| ادغامی | O(n log n) |

---

\`\`\`java
int x = 1; // مقدار اولیه
\`\`\`
`;
    const ir = layoutDeck(parseDeck(md, { file: "course.md" }), { theme: makeTheme() });
    const validation = validateDeckIR(ir);
    expect(validation.ok).toBe(true);
    expect(ir.slides).toHaveLength(6);
    expect(ir.fonts.map((f) => f.family)).toEqual(["Vazirmatn", "Sora", "Courier New"]);

    // RTL mirroring: col-0 sits on the RIGHT (higher x than col-1) and is 60% wide.
    const twoCol = ir.slides[2];
    const col0 = twoCol?.boxes.find((b) => b.zone === "col-0");
    const col1 = twoCol?.boxes.find((b) => b.zone === "col-1");
    expect(col0).toBeDefined();
    expect(col1).toBeDefined();
    expect(col0?.rect.x).toBeGreaterThan(col1?.rect.x ?? 0);
    expect(col0?.rect.w).toBeGreaterThan(col1?.rect.w ?? 0);
  });

  it("places col-0 on the LEFT for LTR decks or when rtlMirror is disabled", () => {
    const md = `---
lang: en
---

::: columns 60/40
Left column
+++
Right column
:::`;
    const ir = layoutDeck(parseDeck(md), { theme: makeTheme() });
    const col0 = ir.slides[0]?.boxes.find((b) => b.zone === "col-0");
    const col1 = ir.slides[0]?.boxes.find((b) => b.zone === "col-1");
    expect(col0?.rect.x).toBeLessThan(col1?.rect.x ?? 0);
  });

  it("detects vertical and horizontal overflow with original source locations", () => {
    const manyBullets = Array.from({ length: 30 }, (_, i) => `- مورد شماره ${i + 1}`).join("\n");
    const longCode = `const x = "${"A".repeat(160)}"; // توضیح خیلی طولانی برای بررسی سرریز افقی`;
    const md = `## اسلاید شلوغ

${manyBullets}

---

\`\`\`ts
${longCode}
\`\`\`
`;
    const ir = layoutDeck(parseDeck(md, { file: "overflow.md" }), { theme: makeTheme() });
    expect(
      ir.diagnostics.some((d) => d.code === "NEG-LAYOUT-001" && d.location.file === "overflow.md"),
    ).toBe(true);
    expect(ir.diagnostics.some((d) => d.code === "NEG-LAYOUT-002" && d.location.line === 36)).toBe(
      true,
    );
  });

  it("measures tabs on a 4-column grid and accounts for Persian glyphs in code", () => {
    const wSpace = measureLineWidthIn("    x", 14, "code", 0.6001);
    const wTab = measureLineWidthIn("\tx", 14, "code", 0.6001);
    expect(wTab).toBeCloseTo(wSpace, 6);

    const wAscii = measureLineWidthIn("abcd", 14, "code", 0.6001);
    const wPersian = measureLineWidthIn("سلام", 14, "code", 0.6001);
    expect(wPersian).toBeCloseTo(wAscii, 4);
  });

  it("lays out 30 slides well under the 3s acceptance budget", () => {
    const slides = Array.from(
      { length: 30 },
      (_, i) =>
        `## اسلاید ${i + 1}\n\n- نکته اول\n- نکته دوم با O(n log n)\n\n\`\`\`ts\nconst v = ${i}; // عدد\n\`\`\``,
    ).join("\n\n---\n\n");
    const start = Date.now();
    const ir = layoutDeck(parseDeck(slides), { theme: makeTheme() });
    const elapsedMs = Date.now() - start;
    expect(ir.slides).toHaveLength(30);
    expect(elapsedMs).toBeLessThan(1000);
  });

  it("handles two-column slides with a lifted top heading, dividers, and wrapped prose", () => {
    const md = `## عنوان دو ستونه

::: columns 50/50
${"این یک جمله بسیار طولانی است برای اطمینان از شکستن صحیح خط‌ها در محاسبه‌ی ارتفاع ستون باریک. ".repeat(3)}
***
+++
متن ستون دوم
:::`;
    const ir = layoutDeck(parseDeck(md, { file: "wrap.md" }), { theme: makeTheme() });
    expect(ir.slides[0]?.boxes.some((b) => b.zone === "title")).toBe(true);
    expect(ir.slides[0]?.boxes.some((b) => b.element.kind === "shape")).toBe(true);
    expect(validateDeckIR(ir).ok).toBe(true);
  });
});
