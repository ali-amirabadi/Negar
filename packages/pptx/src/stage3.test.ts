import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { DEFAULT_CODE_ADVANCE_RATIO, renderPptx, validateOoxmlBuffer } from "./index.ts";

function makeTheme(mode: "light" | "dark"): ThemeTokens {
  const dark = mode === "dark";
  return {
    id: dark ? "negar-dark" : "negar-light",
    name: dark ? "Negar Dark" : "Negar Light",
    mode,
    slideSize: DEFAULT_SLIDE_SIZES["16:9"],
    colors: {
      background: dark ? "#0F0E1A" : "#FAF7F2",
      surface: dark ? "#1A1830" : "#FFFFFF",
      surfaceAlt: dark ? "#252242" : "#F1ECE4",
      ink: dark ? "#FAF7F2" : "#1E1B4B",
      inkMuted: dark ? "#A5A2C2" : "#5B587A",
      primary: "#6D4AFF",
      secondary: "#14B8A6",
      accent: "#F5A524",
      border: dark ? "#3B3766" : "#DDD6CC",
      codeBackground: "#1E1B4B",
      codeBorder: "#312E81",
      codeInk: "#F8FAFC",
      tableHeaderBg: "#1E1B4B",
      tableHeaderInk: "#FFFFFF",
      tableStripeBg: dark ? "#1F1D38" : "#F4F0E9",
      error: "#DC2626",
      warning: "#D97706",
    },
    typography: {
      persianFont: "Vazirmatn",
      latinFont: "Sora",
      codeFont: "Courier New",
      codeFontAdvanceRatio: DEFAULT_CODE_ADVANCE_RATIO,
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

function buildPptxXml(
  md: string,
  mode: "light" | "dark" = "light",
): {
  bytes: Uint8Array;
  slides: string[];
} {
  const theme = makeTheme(mode);
  const parsed = parseDeck(md, { file: "stage3.md" });
  const ir = layoutDeck(applyBidiToDeck(parsed), { theme });
  const bytes = renderPptx(ir);
  const files = unzipSync(bytes);
  const slides: string[] = [];
  for (let i = 1; i <= ir.slides.length; i += 1) {
    const part = files[`ppt/slides/slide${i}.xml`];
    if (part) slides.push(strFromU8(part));
  }
  return { bytes, slides };
}

describe("PPTX Stage 3: Morph, Memory, Algorithm", () => {
  it("emits COM-verified p159:morph AlternateContent and !!morphId shape names", () => {
    const md = `---
lang: fa
transition: morph
---

# عنوان {morph=hero_title}

متن اول {morph=hero_text}

---

## عنوان دوم {transition=morph morph=hero_title}

متن دوم {morph=hero_text}

\`\`\`ts {morph=code_morph}
const a = 1;
\`\`\`
`;
    const { bytes, slides } = buildPptxXml(md);
    const val = validateOoxmlBuffer(bytes, "morph.pptx");
    expect(val.ok, val.errors.join("\n")).toBe(true);
    expect(slides[1]).toContain('Requires="p159"');
    expect(slides[1]).toContain('<p159:morph option="byObject"/>');
    expect(slides[1]).toContain("<p:fade/>");
    expect(slides[0]).toContain('name="!!hero_title"');
    expect(slides[0]).toContain('name="!!hero_text"');
    expect(slides[1]).toContain('name="!!hero_title"');
    expect(slides[1]).toContain('name="!!code_morph"');
  });

  it("renders ::: memory with RTL/LTR mirroring, indexed cells, and glued <p:cxnSp> pointers", () => {
    const makeMd = (dir: "fa" | "en") => `---
lang: ${dir}
---

::: memory
title: ${dir === "fa" ? "پشته و هیپ" : "Stack and Heap"}
stack:
  - n = 4
  - p = ptr:arr
heap:
  - id: arr
    label: ${dir === "fa" ? "آرایه" : "Array"}
    cells: [10, 20, 30]
    highlight: [1]
:::
`;
    const rtl = buildPptxXml(makeMd("fa"), "light");
    const ltr = buildPptxXml(makeMd("en"), "dark");
    expect(validateOoxmlBuffer(rtl.bytes, "mem-rtl.pptx").ok).toBe(true);
    expect(validateOoxmlBuffer(ltr.bytes, "mem-ltr.pptx").ok).toBe(true);

    const rtlXml = rtl.slides[0] ?? "";
    const ltrXml = ltr.slides[0] ?? "";
    expect(rtlXml).toContain("<a:t>پشته </a:t>");
    expect(rtlXml).toContain("<a:t>(Stack)</a:t>");
    expect(rtlXml).toContain("Ptr_p_arr");
    expect(rtlXml).toContain("<a:stCxn ");
    expect(rtlXml).toContain("<a:endCxn ");
    expect(rtlXml).not.toMatch(/[\u2066-\u2069]/);

    // Check Stack panel x coordinate mirrors between RTL (right side) and LTR (left side).
    const stackX = (xml: string): number => {
      const m = xml.match(/name="MemStack_[^"]+"[\s\S]*?<a:off x="(\d+)"/);
      return Number(m?.[1] ?? 0);
    };
    const heapX = (xml: string): number => {
      const m = xml.match(/name="MemHeap_[^"]+"[\s\S]*?<a:off x="(\d+)"/);
      return Number(m?.[1] ?? 0);
    };
    expect(stackX(rtlXml)).toBeGreaterThan(heapX(rtlXml));
    expect(stackX(ltrXml)).toBeLessThan(heapX(ltrXml));
  });

  it("renders ::: algorithm mergesort and bfs as editable step groups with click timing nodes", () => {
    const md = `---
lang: fa
---

::: algorithm mergesort
title: مرتب‌سازی ادغامی
input: [38, 27, 43, 10]
:::

---

::: algorithm bfs
title: جست‌وجوی عرضی
start: S
edges:
  - S -> A, B
  - A -> C
  - B -> D
:::
`;
    const { bytes, slides } = buildPptxXml(md, "dark");
    const val = validateOoxmlBuffer(bytes, "algo.pptx");
    expect(val.ok, val.errors.join("\n")).toBe(true);
    expect(val.stats.groupShapeCount).toBeGreaterThanOrEqual(4);
    expect(val.stats.clickEffectCount).toBeGreaterThanOrEqual(4);
    expect(slides[0]).toContain("AlgoStep_");
    expect(slides[0]).toContain("<p:timing>");
    expect(slides[1]).toContain("AlgoStep_");
    expect(slides[1]).toContain("<p:cxnSp>");
    expect(slides[1]).toContain("صف:");
  });
});
