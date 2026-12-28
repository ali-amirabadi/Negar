import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { describe, expect, it } from "vitest";
import { renderHtml } from "./index.ts";

const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const LIGHT_THEME: ThemeTokens = {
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

describe("@negar/html P2-4 extra layouts, cover scrim, onDark chrome, and internal TOC links", () => {
  it("renders slide IDs, clickable internal TOC links, ellipse nodes, scrim rgba, cover fit, and safe full-bleed", () => {
    const md = `---
header: "H"
footer: "{{slide}}/{{total}}"
progressBar: true
---

# عنوان {.title-slide}

---

## فهرست مطالب {layout=toc}

---

## تمام‌صفحه امن {layout=full-bleed chrome=true}

![hero](./hero.png)

متن سفید خوانا

---

## تمام‌صفحه ناامن {layout=full-bleed}

![bad](https://evil.example/track.png)

متن امن

---

## خط زمانی

::: timeline
- ۱۹۴۵ | Merge Sort
- ۱۹۶۱ | Quicksort
:::
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "p24.md" })), {
      theme: LIGHT_THEME,
      assets: [
        {
          id: "asset-1",
          sourcePath: "./hero.png",
          mimeType: "image/png",
          bytes: TINY_PNG,
          widthPx: 1,
          heightPx: 1,
        },
      ],
    });
    const html = renderHtml(ir);

    expect(html).toContain('id="slide-1"');
    expect(html).toContain('id="slide-3"');
    expect(html).toContain('class="negar-slide-link" href="#slide-3" data-goto-slide="2"');
    expect(html).toContain("object-fit:cover");
    expect(html).toContain("rgba(15,14,26,0.720)");
    expect(html).toContain("border-radius:50%");
    expect(html).toContain(";color:#FAF7F2");
    expect(html).toContain("background:#A78BFA");
    expect(html).toContain("data-goto-slide");
    expect(html).not.toContain("evil.example");
  });
});
