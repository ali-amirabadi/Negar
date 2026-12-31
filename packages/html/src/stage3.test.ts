import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { describe, expect, it } from "vitest";
import { renderHtml } from "./index.ts";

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

function buildHtml(md: string, mode: "light" | "dark" = "light"): string {
  const theme = makeTheme(mode);
  const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "stage3.md" })), { theme });
  return renderHtml(ir);
}

describe("HTML Stage 3: Morph FLIP, Memory SVG, Algorithm SVG steps", () => {
  it("emits data-transition=morph, data-morph-id, and FLIP animation respecting reduced motion", () => {
    const md = `---
lang: fa
transition: morph
---

# عنوان {morph=hero_title}

---

## عنوان دوم {transition=morph morph=hero_title}
`;
    const html = buildHtml(md);
    expect(html).toContain('data-transition="morph"');
    expect(html).toContain('data-morph-id="hero_title"');
    expect(html).toContain("playMorphFlip");
    expect(html).toContain("prefers-reduced-motion: reduce");
    expect(html).toContain("node.animate(");
  });

  it("renders ::: memory as offline inline SVG with XSS escaping", () => {
    const md = `---
lang: fa
---

::: memory
title: "حافظه <script>alert(1)</script>"
stack:
  - p = ptr:arr
heap:
  - id: arr
    label: آرایه
    cells: ["<b>10</b>", 20]
    highlight: [0]
:::
`;
    const html = buildHtml(md);
    expect(html).toContain("<svg ");
    expect(html).toContain("پشته (Stack)");
    expect(html).toContain("هیپ (Heap)");
    expect(html).toContain("marker-end=");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;b&gt;10&lt;/b&gt;");
  });

  it("renders ::: algorithm mergesort & bfs as stacked SVG layers with data-anim-id step parity", () => {
    const md = `---
lang: fa
---

::: algorithm mergesort
title: مرتب‌سازی ادغامی
input: [38, 27, 43, 10]
:::

---

::: algorithm bfs
title: پیمایش عرضی
start: S
edges:
  - S -> A, B
  - A -> C
:::
`;
    const html = buildHtml(md, "dark");
    expect(html).toContain('data-algo="mergesort"');
    expect(html).toContain('data-algo="bfs"');
    expect(html).toContain('class="negar-algo-step"');
    expect(html).toContain(':step:1" data-anim-state="hidden"');
    expect(html).toContain("صف:");
    expect(html).toContain("دیده‌شده:");
    expect(html).not.toMatch(/https?:\/\/cdn/i);
  });
});
