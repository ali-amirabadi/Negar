import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { renderPptx, validateOoxmlBuffer } from "./index.ts";

const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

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

describe("@negar/pptx Slide Master chrome, native slidenum, and RTL progress bar", () => {
  it("puts header, footer, logo, native slidenum, and progress track in slideLayout2 and respects overrides", () => {
    const md = `---
title: تست
author: تیم نگار
lang: fa
digits: persian
header: "درس الگوریتم"
footer: "{{author}} | {{slide}}/{{total}}"
logo: ./mock-logo.png
progressBar: true
---

# عنوان {.title-slide}

---

## عادی RTL

متن

---

## جزئی {header=false logo=false}

متن

---

## خاموش {chrome=false}

متن

---

## LTR slide {dir=ltr}

Hello
`;
    const parsed = parseDeck(md, { file: "chrome.md" });
    const ir = layoutDeck(applyBidiToDeck(parsed), {
      theme: makeTheme(),
      assets: [
        {
          id: "deck-logo",
          sourcePath: "./mock-logo.png",
          mimeType: "image/png",
          bytes: TINY_PNG,
          widthPx: 180,
          heightPx: 60,
        },
      ],
    });

    const bytes = renderPptx(ir);
    const check = validateOoxmlBuffer(bytes, "chrome.pptx");
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);

    const zip = unzipSync(bytes);
    const layout2 = strFromU8(zip["ppt/slideLayouts/slideLayout2.xml"] ?? new Uint8Array());
    const layout2Rels = strFromU8(
      zip["ppt/slideLayouts/_rels/slideLayout2.xml.rels"] ?? new Uint8Array(),
    );
    expect(layout2).toContain('name="DeckHeader"');
    expect(layout2).toContain('name="DeckFooter"');
    expect(layout2).toContain('name="DeckLogo"');
    expect(layout2).toContain('name="ProgressTrack"');
    expect(layout2).toContain('type="slidenum"');
    expect(layout2Rels).toContain("../media/media1.png");

    // Title (slide 1) & chrome=false (slide 4) use clean blank layout1 with no ProgressBarFill.
    expect(strFromU8(zip["ppt/slides/_rels/slide1.xml.rels"] ?? new Uint8Array())).toContain(
      "slideLayout1.xml",
    );
    expect(strFromU8(zip["ppt/slides/slide1.xml"] ?? new Uint8Array())).not.toContain(
      "ProgressBarFill",
    );
    expect(strFromU8(zip["ppt/slides/_rels/slide4.xml.rels"] ?? new Uint8Array())).toContain(
      "slideLayout1.xml",
    );
    expect(strFromU8(zip["ppt/slides/slide4.xml"] ?? new Uint8Array())).not.toContain(
      "ProgressBarFill",
    );

    // Slide 2 (normal RTL) points to slideLayout2 and anchors ProgressBarFill on the RIGHT edge (x > 0).
    expect(strFromU8(zip["ppt/slides/_rels/slide2.xml.rels"] ?? new Uint8Array())).toContain(
      "slideLayout2.xml",
    );
    const slide2Xml = strFromU8(zip["ppt/slides/slide2.xml"] ?? new Uint8Array());
    expect(slide2Xml).toContain('name="ProgressBarFill"');
    const rtlFillMatch = /name="ProgressBarFill"[\s\S]*?<a:off x="(\d+)"/.exec(slide2Xml);
    expect(Number(rtlFillMatch?.[1] ?? "0")).toBeGreaterThan(0);

    // Slide 3 (partial override) uses layout1 and emits only footer + slidenum + progress (no DeckHeader/DeckLogo).
    expect(strFromU8(zip["ppt/slides/_rels/slide3.xml.rels"] ?? new Uint8Array())).toContain(
      "slideLayout1.xml",
    );
    const slide3Xml = strFromU8(zip["ppt/slides/slide3.xml"] ?? new Uint8Array());
    expect(slide3Xml).not.toContain('name="DeckHeader"');
    expect(slide3Xml).not.toContain('name="DeckLogo"');
    expect(slide3Xml).toContain('name="DeckFooter"');
    expect(slide3Xml).toContain('type="slidenum"');

    // Slide 5 (explicit LTR) anchors ProgressBarFill at x="0".
    const slide5Xml = strFromU8(zip["ppt/slides/slide5.xml"] ?? new Uint8Array());
    const ltrFillMatch = /name="ProgressBarFill"[\s\S]*?<a:off x="(\d+)"/.exec(slide5Xml);
    expect(Number(ltrFillMatch?.[1] ?? "-1")).toBe(0);

    // SVG logo skips broken PPTX <p:pic> while still passing validation.
    const svgIr = layoutDeck(applyBidiToDeck(parsed), {
      theme: makeTheme(),
      assets: [
        {
          id: "deck-logo",
          sourcePath: "./mock-logo.svg",
          mimeType: "image/svg+xml",
          bytes: strToU8('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>'),
        },
      ],
    });
    const svgZip = unzipSync(renderPptx(svgIr));
    expect(
      strFromU8(svgZip["ppt/slideLayouts/slideLayout2.xml"] ?? new Uint8Array()),
    ).not.toContain('name="DeckLogo"');
  });
});
