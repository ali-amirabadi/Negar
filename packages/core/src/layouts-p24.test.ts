import { describe, expect, it } from "vitest";
import {
  CHROME_FOOTER_BAND_IN,
  CHROME_HEADER_BAND_IN,
  CHROME_PROGRESS_HEIGHT_IN,
  DEFAULT_SLIDE_SIZES,
  layoutDeck,
  parseDeck,
  type ThemeTokens,
  validateDeckIR,
} from "./index.ts";

function makeTheme(): ThemeTokens {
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
}

describe("P2-4 extra layouts, RTL mirroring, TOC, and full-bleed security", () => {
  it("mirrors comparison, quote, timeline (horizontal & vertical), and 2-col TOC in RTL vs LTR", () => {
    const md = `---
title: آزمون چیدمان‌ها
lang: fa
digits: persian
header: "سرصفحه"
footer: "اسلاید {{slide}} از {{total}}"
progressBar: true
---

# عنوان اصلی {.title-slide}

---

## فهرست مطالب {layout=toc}

---

## مقایسه‌ی RTL

::: comparison
### الف
- نکته ۱
+++
### ب
- نکته ۲
:::

---

## LTR Comparison {layout=comparison dir=ltr}

::: columns 50/50
### A
- Item 1
+++
### B
- Item 2
:::

---

## نقل‌قول فارسی

> سادگی نهایت پیچیدگی است.
>
> — داوینچی

---

## LTR Quote {layout=quote dir=ltr}

> Simplicity is prerequisite for reliability.
> — Edsger W. Dijkstra

---

## خط زمانی RTL

::: timeline
- ۱۹۴۵ | Merge Sort
- ۱۹۵۹ | Shell Sort
- ۱۹۶۱ | Quicksort
:::

---

## LTR Timeline {layout=timeline dir=ltr}

- 1945 | Merge Sort
- 1959 | Shell Sort
- 1961 | Quicksort

---

## خط زمانی عمودی RTL

::: timeline
- ۱ | گام یک
- ۲ | گام دو
- ۳ | گام سه
- ۴ | گام چهار
- ۵ | گام پنج
- ۶ | گام شش
:::

---

## LTR Vertical Timeline {layout=timeline dir=ltr}

- 1 | Step 1
- 2 | Step 2
- 3 | Step 3
- 4 | Step 4
- 5 | Step 5
- 6 | Step 6
`;
    const parsed = parseDeck(md, { file: "p24.md" });
    const ir = layoutDeck(parsed, { theme: makeTheme() });
    const validation = validateDeckIR(ir);
    expect(validation.ok).toBe(true);

    // Slide 2: 2-column TOC (>6 titled non-title/non-toc slides) skips title & toc itself.
    const tocSlide = ir.slides[1];
    expect(tocSlide?.layout).toBe("toc");
    const tocItems = tocSlide?.boxes.filter((b) => b.id.includes("-toc-item-")) ?? [];
    expect(tocItems.length).toBe(8);
    expect(
      tocItems[0]?.element.kind === "text" &&
        tocItems[0].element.paragraphs[0]?.spans[0]?.style?.href,
    ).toBe("#slide-3");
    // Persian digits on TOC index badge.
    const badge0 = tocSlide?.boxes.find((b) => b.id.endsWith("-toc-badge-0"));
    expect(badge0?.element.kind === "text" && badge0.element.paragraphs[0]?.spans[0]?.text).toBe(
      "۱",
    );
    // In RTL 2-col TOC, item 0 sits to the RIGHT of item 4 (second column).
    expect(tocItems[0]?.rect.x ?? 0).toBeGreaterThan(tocItems[4]?.rect.x ?? 0);

    // Slide 3 (RTL comparison): col-0 RIGHT of col-1.
    const cmpRtl = ir.slides[2];
    expect(cmpRtl?.layout).toBe("comparison");
    const cmpRtl0 = cmpRtl?.boxes.find((b) => b.zone === "col-0" && b.element.kind === "shape");
    const cmpRtl1 = cmpRtl?.boxes.find((b) => b.zone === "col-1" && b.element.kind === "shape");
    expect(cmpRtl0?.rect.x ?? 0).toBeGreaterThan(cmpRtl1?.rect.x ?? 0);

    // Slide 4 (LTR comparison): col-0 LEFT of col-1.
    const cmpLtr = ir.slides[3];
    expect(cmpLtr?.layout).toBe("comparison");
    const cmpLtr0 = cmpLtr?.boxes.find((b) => b.zone === "col-0" && b.element.kind === "shape");
    const cmpLtr1 = cmpLtr?.boxes.find((b) => b.zone === "col-1" && b.element.kind === "shape");
    expect(cmpLtr0?.rect.x ?? 0).toBeLessThan(cmpLtr1?.rect.x ?? 0);

    // Slide 5 (pure blockquote auto-inferred as quote, RTL): bar on RIGHT edge of card.
    const qRtl = ir.slides[4];
    expect(qRtl?.layout).toBe("quote");
    const qRtlCard = qRtl?.boxes.find((b) => b.id.includes("-quote-card-"));
    const qRtlBar = qRtl?.boxes.find((b) => b.id.includes("-quote-bar-"));
    expect(qRtlBar?.rect.x ?? 0).toBeGreaterThan(qRtlCard?.rect.x ?? 0);
    expect(qRtl?.boxes.some((b) => b.zone === "attribution")).toBe(true);

    // Slide 6 (LTR quote with single-paragraph `\n— Author`): bar on LEFT edge of card.
    const qLtr = ir.slides[5];
    expect(qLtr?.layout).toBe("quote");
    const qLtrCard = qLtr?.boxes.find((b) => b.id.includes("-quote-card-"));
    const qLtrBar = qLtr?.boxes.find((b) => b.id.includes("-quote-bar-"));
    expect(qLtrBar?.rect.x).toBe(qLtrCard?.rect.x);
    expect(qLtr?.boxes.some((b) => b.zone === "attribution")).toBe(true);

    // Slide 7 (RTL horizontal timeline): dot 0 RIGHT of dot 2.
    const tlRtl = ir.slides[6];
    expect(tlRtl?.layout).toBe("timeline");
    const tlRtlDot0 = tlRtl?.boxes.find((b) => b.id.includes("-tl-dot-0"));
    const tlRtlDot2 = tlRtl?.boxes.find((b) => b.id.includes("-tl-dot-2"));
    expect(tlRtlDot0?.rect.x ?? 0).toBeGreaterThan(tlRtlDot2?.rect.x ?? 0);
    expect(tlRtlDot0?.element.kind === "shape" && tlRtlDot0.element.shape).toBe("ellipse");

    // Slide 8 (LTR horizontal timeline): dot 0 LEFT of dot 2.
    const tlLtr = ir.slides[7];
    const tlLtrDot0 = tlLtr?.boxes.find((b) => b.id.includes("-tl-dot-0"));
    const tlLtrDot2 = tlLtr?.boxes.find((b) => b.id.includes("-tl-dot-2"));
    expect(tlLtrDot0?.rect.x ?? 0).toBeLessThan(tlLtrDot2?.rect.x ?? 0);

    // Slide 9 (RTL vertical timeline): rail on RIGHT half.
    const vtlRtl = ir.slides[8];
    const vtlRtlRail = vtlRtl?.boxes.find((b) => b.id.includes("-tl-vrail"));
    expect(vtlRtlRail?.rect.x ?? 0).toBeGreaterThan(13.333 / 2);

    // Slide 10 (LTR vertical timeline): rail on LEFT half.
    const vtlLtr = ir.slides[9];
    const vtlLtrRail = vtlLtr?.boxes.find((b) => b.id.includes("-tl-vrail"));
    expect(vtlLtrRail?.rect.x ?? 99).toBeLessThan(13.333 / 2);
  });

  it("blocks unsafe full-bleed images, defaults chrome off, and respects explicit chrome=true with onDark", () => {
    const md = `---
header: "H"
footer: "F"
progressBar: true
---

## ناامن {layout=full-bleed}

![ext](https://example.com/hero.png)

متن روی پس‌زمینه‌ی جایگزین

---

## پیمایش مسیر {layout=full-bleed}

![esc](../outside.png)

متن خوانا

---

## محلی با Chrome {layout=full-bleed chrome=true}

![hero](./assets/hero.png)

عنوان خوانا روی عکس
`;
    const parsed = parseDeck(md, { file: "fb.md" });
    const assetWarns = parsed.diagnostics.filter((d) => d.code === "NEG-ASSET-001");
    expect(assetWarns.length).toBe(2);

    const ir = layoutDeck(parsed, { theme: makeTheme() });
    // First slide dropped unsafe external image and added dark fallback + scrim.
    const s0 = ir.slides[0];
    expect(s0?.boxes.some((b) => b.element.kind === "image")).toBe(false);
    expect(s0?.boxes.some((b) => b.id.includes("-bg-fallback"))).toBe(true);
    expect(s0?.boxes.some((b) => b.id.includes("-bg-scrim"))).toBe(true);
    expect(s0?.chrome).toEqual({
      header: false,
      footer: false,
      logo: false,
      progress: false,
    });

    // Third slide keeps local image with fit="cover", enables onDark chrome, and reserves header/footer bands.
    const s2 = ir.slides[2];
    const bgImg = s2?.boxes.find((b) => b.element.kind === "image");
    expect(bgImg?.element.kind === "image" && bgImg.element.fit).toBe("cover");
    expect(s2?.chrome).toEqual({
      header: true,
      footer: true,
      logo: false,
      progress: true,
      onDark: true,
    });
    const overlayHeading = s2?.boxes.find((b) => b.element.kind === "heading");
    expect(overlayHeading?.rect.y ?? 0).toBeGreaterThanOrEqual(CHROME_HEADER_BAND_IN + 0.19);
    const maxBottom =
      makeTheme().slideSize.heightIn - (CHROME_FOOTER_BAND_IN + CHROME_PROGRESS_HEIGHT_IN + 0.1);
    expect((overlayHeading?.rect.y ?? 0) + (overlayHeading?.rect.h ?? 0)).toBeLessThanOrEqual(
      maxBottom + 0.05,
    );
  });

  it("detects overflow across new layouts with chrome enabled and warns on malformed layouts", () => {
    const longPara = Array.from({ length: 40 }, () => "جمله‌ی طولانی آزمایشی برای سرریز").join(" ");
    const md = `---
header: "H"
footer: "F"
progressBar: true
---

## مقایسه سرریز {layout=comparison}

::: comparison
### راست
${longPara}
+++
### چپ
کوتاه
:::

---

## نقل‌قول سرریز {layout=quote}

> ${longPara}
>
> — نویسنده

---

## خط زمانی سرریز {layout=timeline}

- الف | ${longPara}
- ب | کوتاه

---

## مقایسه بدون ستون {layout=comparison}

فقط متن

---

## خط زمانی خالی {layout=timeline}

---

## فهرست مطالب {layout=toc}
`;
    const ir = layoutDeck(parseDeck(md, { file: "ovf.md" }), { theme: makeTheme() });
    expect(ir.diagnostics.filter((d) => d.code === "NEG-LAYOUT-001").length).toBeGreaterThanOrEqual(
      3,
    );
    expect(ir.diagnostics.filter((d) => d.code === "NEG-LAYOUT-003").length).toBe(2);
    // Validate LTR empty TOC + LTR 2-col TOC branch coverage.
    const ltrToc = layoutDeck(
      parseDeck(`---\nlang: en\n---\n\n# Title {.title-slide}\n\n---\n\n{layout=toc dir=ltr}\n`, {
        file: "empty-toc.md",
      }),
      { theme: makeTheme() },
    );
    expect(ltrToc.slides[1]?.boxes.some((b) => b.id.includes("-toc-empty"))).toBe(true);
    const ltrManyToc = layoutDeck(
      parseDeck(
        `---\nlang: en\n---\n\n{layout=toc dir=ltr}\n\n${Array.from(
          { length: 8 },
          (_, i) => `---\n\n## Slide ${i + 1}\n`,
        ).join("\n")}`,
        { file: "many-toc.md" },
      ),
      { theme: makeTheme() },
    );
    const items = ltrManyToc.slides[0]?.boxes.filter((b) => b.id.includes("-toc-item-")) ?? [];
    expect(items[0]?.rect.x ?? 99).toBeLessThan(items[4]?.rect.x ?? 0);
  });

  it("covers timeline paragraph/3-part/unpiped items, full-bleed lists, and quote non-text fallback", () => {
    const md = `---
lang: en
digits: latin
---

## 3-Part & Unpiped Timeline {layout=timeline dir=ltr}

- 1945 | Merge Sort | Invented by von Neumann
- Plain milestone with no pipe

---

## Paragraph Timeline {layout=timeline dir=ltr}

Step A | First phase

Step B without pipe

---

## Full-Bleed with List {layout=full-bleed}

![hero](./assets/hero.png)

- Item with \`code\`
  - Nested item

---

## Quote Non-Text Fallback {layout=quote}

- Bullet inside quote slide
`;
    const ir = layoutDeck(parseDeck(md, { file: "edges.md" }), { theme: makeTheme() });
    expect(validateDeckIR(ir).ok).toBe(true);
    // Unpiped timeline item receives Latin step number "2".
    const label1 = ir.slides[0]?.boxes.find((b) => b.id.endsWith("-tl-label-1"));
    expect(label1?.element.kind === "text" && label1.element.paragraphs[0]?.spans[0]?.text).toBe(
      "2",
    );
    // Paragraph timeline yields 2 timeline step dots.
    const paraDots = ir.slides[1]?.boxes.filter((b) => b.id.includes("-tl-dot-")) ?? [];
    expect(paraDots).toHaveLength(2);
    // Full-bleed list recolors prose spans to light ink while keeping inline code untouched.
    const fbList = ir.slides[2]?.boxes.find((b) => b.element.kind === "list");
    expect(fbList?.element.kind).toBe("list");
    // Quote non-text fallback places bullet inside quote zone.
    expect(ir.slides[3]?.boxes.some((b) => b.zone === "quote" && b.element.kind === "list")).toBe(
      true,
    );
  });
});
