import { describe, expect, it } from "vitest";
import { analyzeDeckHealth } from "./doctor.ts";
import { layoutDeck } from "./layout/layout-deck.ts";
import { parseDeck } from "./parser/parse-deck.ts";
import { DEFAULT_SLIDE_SIZES, type ThemeTokens } from "./theme.ts";

const LIGHT: ThemeTokens = {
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
    warning: "#B45309",
  },
  typography: {
    persianFont: "Vazirmatn",
    latinFont: "Sora",
    codeFont: "Courier New",
    codeFontAdvanceRatio: 0.6001,
    titleSizePt: 38,
    subtitleSizePt: 20,
    headingSizePt: 26,
    bodySizePt: 18,
    codeSizePt: 14,
    tableSizePt: 14,
    captionSizePt: 12,
    lineHeight: 1.4,
    codeLineHeight: 1.45,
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
    boxPaddingIn: 0.25,
    bulletIndentIn: 0.35,
    cornerRadiusIn: 0.08,
  },
  rtlMirror: true,
};

describe("analyzeDeckHealth (negar doctor)", () => {
  it("passes a clean concise Persian deck and estimates talk time", () => {
    const md = `---
lang: fa
---

# مقدمه‌ی الگوریتم

- نکته‌ی اول درباره پیچیدگی زمانی
- نکته‌ی دوم درباره مرتب‌سازی ادغامی
  - زیرنکته about merge

::: notes
این اسلاید حدود بیست ثانیه معرفی دارد.
:::
`;
    const ir = layoutDeck(parseDeck(md, { file: "clean.md" }), { theme: LIGHT });
    const report = analyzeDeckHealth(ir);
    expect(report.ok).toBe(true);
    expect(report.diagnostics).toEqual([]);
    expect(report.totalWords).toBeGreaterThanOrEqual(12);
    expect(report.estimatedSeconds).toBeGreaterThan(10);
    expect(report.estimatedMinutes).toBeGreaterThanOrEqual(1);
    expect(report.slideStats).toHaveLength(1);
  });

  it("flags crowding, missing/generic alt text, low-contrast element color, reading order, and long slides", () => {
    const manyBullets = Array.from({ length: 8 }, (_, i) =>
      `- نکته شماره ${i + 1} `.repeat(4),
    ).join("\n");
    const md = `---
lang: fa
---

## اسلاید شلوغ

${manyBullets}

![تصویر](./hero.png)

![](./empty.png)

\`\`\`ts
${Array.from({ length: 6 }, (_, i) => `const x${i} = ${i};`).join("\n")}
\`\`\`

$$E = mc^2$$

| ستون | مقدار |
|---|---|
| الف | ۱ |

::: notes
${"توضیح طولانی برای سخنران جهت بررسی تخمین زمان ارائه ".repeat(35)}
:::
`;
    const ir = layoutDeck(parseDeck(md, { file: "noisy.md" }), { theme: LIGHT });
    // Inject a low-contrast heading color override, overflow flag, and inverted reading order box.
    const slide0 = ir.slides[0];
    if (slide0 && slide0.boxes.length >= 2) {
      const h = slide0.boxes[0];
      if (h?.element.kind === "heading") {
        h.element.color = "#EEEEEE";
      }
      const b1 = slide0.boxes[1];
      if (b1) {
        b1.rect.y = 0.05;
        b1.overflow = {
          horizontal: false,
          vertical: true,
          estimatedWidthIn: 5,
          estimatedHeightIn: 6,
          availableWidthIn: 8,
          availableHeightIn: 5,
        };
      }
    }
    const report = analyzeDeckHealth(ir);
    const codes = new Set(report.diagnostics.map((d) => d.code));
    expect(codes.has("NEG-DOCTOR-001")).toBe(true);
    expect(codes.has("NEG-DOCTOR-002")).toBe(true);
    expect(codes.has("NEG-DOCTOR-003")).toBe(true);
    expect(codes.has("NEG-DOCTOR-004")).toBe(true);
    expect(codes.has("NEG-DOCTOR-005")).toBe(true);
    expect(report.diagnostics.some((d) => d.message.includes("overflows"))).toBe(true);
  });

  it("checks LTR/RTL same-row reading order, text contrast overrides, and rich slide pacing", () => {
    const md = `---
lang: en
dir: ltr
---

## Rich Elements {layout=full-bleed}

Sample body paragraph for contrast check.

::: qr
url: https://example.com
label: Docs
:::

::: algorithm bfs
start: S
edges:
  - S -> A, B
  - A -> C
:::

---

## Comparison {layout=comparison}

- Left item

- Right item
`;
    const ir = layoutDeck(parseDeck(md, { file: "rich.md" }), { theme: LIGHT });
    const slide0 = ir.slides[0];
    if (slide0) {
      const textBox = slide0.boxes.find((b) => b.element.kind === "text");
      if (textBox && textBox.element.kind === "text") {
        textBox.element.color = "#222050";
      }
    }
    const slide1 = ir.slides[1];
    if (slide1) {
      const content = slide1.boxes.filter(
        (b) => b.element.kind !== "shape" && b.zone !== "background",
      );
      const a = content[0];
      const b = content[1];
      if (a && b) {
        a.rect.y = 2;
        b.rect.y = 2;
        a.rect.x = 7;
        b.rect.x = 1;
      }
    }
    const rtlMd = `---
lang: fa
---

## مقایسه

- راست
- چپ
`;
    const rtlIr = layoutDeck(parseDeck(rtlMd, { file: "rtl.md" }), {
      theme: LIGHT,
    });
    const r0 = rtlIr.slides[0];
    if (r0 && r0.boxes.length >= 2) {
      const a = r0.boxes[0];
      const b = r0.boxes[1];
      if (a && b) {
        a.rect.y = 1.5;
        b.rect.y = 1.5;
        a.rect.x = 1;
        b.rect.x = 7;
      }
    }
    const report = analyzeDeckHealth(ir);
    expect(report.diagnostics.some((d) => d.code === "NEG-DOCTOR-002")).toBe(true);
    expect(report.diagnostics.some((d) => d.code === "NEG-DOCTOR-004")).toBe(true);
    expect(report.slideStats[0]?.estimatedSeconds).toBeGreaterThanOrEqual(45);

    const rtlReport = analyzeDeckHealth(rtlIr);
    expect(
      rtlReport.diagnostics.some((d) => d.code === "NEG-DOCTOR-004" && d.message.includes("RTL")),
    ).toBe(true);
  });

  it("does not emit false NEG-DOCTOR-004 on RTL comparison columns or NEG-DOCTOR-001 on a single quiz", () => {
    const md = `---
lang: fa
dir: rtl
---

## مقایسه‌ی Stack و Queue {layout=comparison}

::: comparison 50/50
### پشته (Stack)

- ورود و خروج از یک سر
- ساختار LIFO
- مناسب برای فراخوانی تابع
+++
### صف (Queue)

- ورود از انتها، خروج از ابتدا
- ساختار FIFO
- مناسب برای زمان‌بندی
:::

---

## سؤال مرور {layout=quiz}

::: quiz
question: کدام ساختار از اصل LIFO پیروی می‌کند؟
- A) پشته (Stack)
- B) صف (Queue)
- C) لیست پیوندی
answer: A
explanation: آخرین عنصر اضافه‌شده به پشته، اولین عنصر خارج‌شده است.
:::
`;
    const ir = layoutDeck(parseDeck(md, { file: "cmp-quiz.md" }), { theme: LIGHT });
    const report = analyzeDeckHealth(ir);
    expect(report.diagnostics.filter((d) => d.code === "NEG-DOCTOR-004")).toEqual([]);
    expect(report.diagnostics.filter((d) => d.code === "NEG-DOCTOR-001")).toEqual([]);
  });

  it("still flags genuinely crowded slides and genuinely inverted comparison columns", () => {
    const crowdedMd = `---
lang: fa
dir: rtl
---

## اسلاید واقعاً شلوغ

پاراگراف اول

---

پاراگراف دوم
`;
    const md7 = `---
lang: fa
dir: rtl
---

## هفت عنصر

پاراگراف اول

\`a\`

\`b\`

$$x=1$$

$$y=2$$

$$z=3$$

$$w=4$$
`;
    const crowdedIr = layoutDeck(parseDeck(md7, { file: "crowded.md" }), { theme: LIGHT });
    const crowdedReport = analyzeDeckHealth(crowdedIr);
    expect(crowdedReport.diagnostics.some((d) => d.code === "NEG-DOCTOR-001")).toBe(true);

    // Inverted RTL columns (`col-1` placed to the right of `col-0`) must still warn.
    const cmpIr = layoutDeck(parseDeck(crowdedMd, { file: "cmp.md" }), { theme: LIGHT });
    const s0 = cmpIr.slides[0];
    if (s0 && s0.boxes.length >= 2) {
      const b0 = s0.boxes[0];
      const b1 = s0.boxes[1];
      if (b0 && b1) {
        b0.zone = "col-0";
        b1.zone = "col-1";
        b0.rect.x = 1;
        b1.rect.x = 7;
      }
    }
    const cmpReport = analyzeDeckHealth(cmpIr);
    expect(
      cmpReport.diagnostics.some((d) => d.code === "NEG-DOCTOR-004" && d.message.includes("RTL")),
    ).toBe(true);
  });
});
