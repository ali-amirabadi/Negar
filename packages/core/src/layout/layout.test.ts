import { describe, expect, it } from "vitest";
import {
  createHeuristicTextMeasurer,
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

  it("covers empty, Latin wide/narrow/tab, heading levels, LTR text/table, nested lists, and image ratios", () => {
    const measurer = createHeuristicTextMeasurer(0.6);
    expect(measureLineWidthIn("", 14, "code")).toBe(0);
    expect(measurer.measureText("MW@\tij. a", 18, "latin")).toBeGreaterThan(0);
    expect(measureLineWidthIn("سلام\tخوب", 18, "persian")).toBeGreaterThan(0);

    const theme = makeTheme();
    const superLongWord = "A".repeat(80);
    const wrapped = measurer.measureElement(
      {
        id: "t-wrap",
        kind: "text",
        paragraphs: [
          {
            id: "p-1",
            dir: "ltr",
            spans: [{ text: `${superLongWord} next ${superLongWord}` }],
          },
          { id: "p-empty", dir: "rtl", spans: [{ text: "\n" }] },
        ],
        location: { line: 1, column: 1 },
      },
      2.2,
      theme,
    );
    expect(wrapped.lineCount).toBeGreaterThan(2);

    const h3 = measurer.measureElement(
      {
        id: "h-3",
        kind: "heading",
        level: 3,
        paragraph: { id: "p-h3", dir: "ltr", spans: [{ text: "Subtitle" }] },
        location: { line: 1, column: 1 },
      },
      6,
      theme,
    );
    const h4 = measurer.measureElement(
      {
        id: "h-4",
        kind: "heading",
        level: 4,
        paragraph: { id: "p-h4", dir: "rtl", spans: [{ text: "تیتر کوچک" }] },
        location: { line: 1, column: 1 },
      },
      6,
      theme,
    );
    expect(h3.heightIn).toBeGreaterThan(h4.heightIn);

    const imgSized = measurer.measureElement(
      {
        id: "img-sized",
        kind: "image",
        src: "./a.png",
        alt: "a",
        widthPx: 800,
        heightPx: 400,
        location: { line: 1, column: 1 },
      },
      8,
      theme,
    );
    expect(imgSized.widthIn).toBeCloseTo(7.5, 2);
    expect(imgSized.heightIn).toBeCloseTo(3.75, 2);

    const headlessTable = measurer.measureElement(
      {
        id: "tbl-no-hdr",
        kind: "table",
        dir: "ltr",
        headers: [],
        rows: [
          [
            {
              paragraphs: [
                {
                  id: "p-c1",
                  dir: "ltr",
                  spans: [{ text: "Long LTR table cell value wrapping cleanly" }],
                },
              ],
              isHeader: false,
            },
          ],
        ],
        location: { line: 1, column: 1 },
      },
      2.5,
      theme,
    );
    expect(headlessTable.lineCount).toBe(1);

    const shapeBox = measurer.measureElement(
      { id: "sh-1", kind: "shape", shape: "divider", location: { line: 1, column: 1 } },
      5,
      theme,
    );
    expect(shapeBox.heightIn).toBe(0.08);
  });

  it("measures display math (empty, frac, sum, sqrt, matrix/cases) and inline math inside text/lists", () => {
    const md = `## فرمول‌ها

متن با فرمول درون‌خطی $\\frac{a+b}{c-d}$ و $x^2$

- مورد اول با فرمول $\\sum_{i=1}^n i$

$$
\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}
$$

$$
\\sqrt{x^2 + y^2} + \\sum_{i=1}^n \\frac{1}{i}
$$
`;
    const ir = layoutDeck(parseDeck(md, { file: "math-layout.md" }), { theme: makeTheme() });
    const mathBoxes = ir.slides[0]?.boxes.filter((b) => b.element.kind === "math") ?? [];
    expect(mathBoxes).toHaveLength(2);
    expect(mathBoxes[0]?.rect.h).toBeGreaterThan(0.5);

    const measurer = createHeuristicTextMeasurer();
    const emptyMath = measurer.measureElement(
      { id: "m-empty", kind: "math", latex: "   ", location: { line: 1, column: 1 } },
      6,
      makeTheme(),
    );
    expect(emptyMath.lineCount).toBe(1);

    const tallCases = measurer.measureElement(
      {
        id: "m-cases",
        kind: "math",
        latex: String.raw`\begin{cases} \frac{1}{2} & a \\ 2 & b \\ 3 & c \\ 4 & d \\ 5 & e \\ 6 & f \end{cases}`,
        location: { line: 1, column: 1 },
      },
      6,
      makeTheme(),
    );
    expect(tallCases.heightIn).toBeGreaterThan(2.5);

    const persianTextMath = measurer.measureElement(
      {
        id: "m-text",
        kind: "math",
        latex: String.raw`x \text{ اگر } y > 0`,
        location: { line: 1, column: 1 },
      },
      6,
      makeTheme(),
    );
    expect(persianTextMath.widthIn).toBeGreaterThan(0.5);

    const unclosedTextMath = measurer.measureElement(
      {
        id: "m-unclosed",
        kind: "math",
        latex: "\\text{{|".repeat(500),
        location: { line: 1, column: 1 },
      },
      6,
      makeTheme(),
    );
    expect(unclosedTextMath.widthIn).toBeGreaterThan(0.5);

    const plainTable = measurer.measureElement(
      {
        id: "t-plain",
        kind: "table",
        dir: "rtl",
        headers: [],
        rows: [[{ paragraphs: [{ id: "p1", dir: "rtl", spans: [{ text: "ساده" }] }] }]],
        location: { line: 1, column: 1 },
      },
      4,
      makeTheme(),
    );
    const mathTable = measurer.measureElement(
      {
        id: "t-math",
        kind: "table",
        dir: "rtl",
        headers: [],
        rows: [
          [
            {
              paragraphs: [
                {
                  id: "p2",
                  dir: "rtl",
                  spans: [{ text: "\\frac{a+b}{c-d}", style: { math: true } }],
                },
              ],
            },
          ],
        ],
        location: { line: 1, column: 1 },
      },
      4,
      makeTheme(),
    );
    expect(mathTable.heightIn).toBeGreaterThan(plainTable.heightIn);
  });
});
