import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { renderPptx, validateOoxmlBuffer } from "./index.ts";

const SQUARE_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function makeTheme(mode: "light" | "dark" = "light"): ThemeTokens {
  return {
    id: mode === "dark" ? "negar-dark" : "negar-light",
    name: mode === "dark" ? "Negar Dark" : "Negar Light",
    mode,
    slideSize: DEFAULT_SLIDE_SIZES["16:9"],
    colors:
      mode === "dark"
        ? {
            background: "#0F0E1A",
            surface: "#1E1B4B",
            surfaceAlt: "#262259",
            ink: "#FAF7F2",
            inkMuted: "#C4C1E0",
            primary: "#6D4AFF",
            secondary: "#14B8A6",
            accent: "#F5A524",
            border: "#363173",
            codeBackground: "#161333",
            codeBorder: "#363173",
            codeInk: "#F8FAFC",
            tableHeaderBg: "#312E81",
            tableHeaderInk: "#FAF7F2",
            tableStripeBg: "#181538",
            error: "#F87171",
            warning: "#FBBF24",
          }
        : {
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

describe("@negar/pptx P2-4 native layouts, cover crop, scrim, and internal TOC links", () => {
  it("renders valid OOXML with ellipse nodes, alpha scrim, cover srcRect, onDark chrome, and hlinkClick jumps", () => {
    const md = `---
title: P2-4
lang: fa
digits: persian
header: "سرصفحه"
footer: "{{slide}}/{{total}}"
progressBar: true
---

# عنوان {.title-slide}

---

## فهرست مطالب {layout=toc}

---

## مقایسه

::: comparison
### راست
- الف
+++
### چپ
- ب
:::

---

## تمام‌صفحه با Chrome {layout=full-bleed chrome=true}

![hero](./hero.png)

متن خوانا

---

## نقل‌قول {layout=quote}

> سادگی نهایت پیچیدگی است.
>
> — داوینچی

---

## خط زمانی

::: timeline
- ۱۹۴۵ | Merge Sort
- ۱۹۶۱ | Quicksort
- ۲۰۰۲ | Timsort
:::
`;
    const parsed = parseDeck(md, { file: "p24.md" });
    const lightIr = layoutDeck(applyBidiToDeck(parsed), {
      theme: makeTheme("light"),
      assets: [
        {
          id: "asset-1",
          sourcePath: "./hero.png",
          mimeType: "image/png",
          bytes: SQUARE_PNG,
          widthPx: 400,
          heightPx: 400,
        },
      ],
    });
    const bytes = renderPptx(lightIr);
    const check = validateOoxmlBuffer(bytes, "p24-light.pptx");
    expect(check.errors).toEqual([]);
    expect(check.ok).toBe(true);

    const zip = unzipSync(bytes);
    // Slide 2 (TOC) emits native slide-jump hlinkClick + matching slide relationships.
    const tocXml = strFromU8(zip["ppt/slides/slide2.xml"] ?? new Uint8Array());
    const tocRels = strFromU8(zip["ppt/slides/_rels/slide2.xml.rels"] ?? new Uint8Array());
    expect(tocXml).toContain('action="ppaction://hlinksldjump"');
    expect(tocRels).toContain('Target="slide3.xml"');
    expect(tocRels).toContain('Target="slide4.xml"');
    expect(tocRels).toContain('Target="slide5.xml"');
    expect(tocRels).toContain('Target="slide6.xml"');

    // Slide 4 (full-bleed with chrome=true) uses blank layout1 (not buried layout2),
    // crops square image with <a:srcRect t="..." b="..."/>, adds 72% alpha scrim, and renders light onDark chrome.
    const fbXml = strFromU8(zip["ppt/slides/slide4.xml"] ?? new Uint8Array());
    const fbRels = strFromU8(zip["ppt/slides/_rels/slide4.xml.rels"] ?? new Uint8Array());
    expect(fbRels).toContain("slideLayout1.xml");
    expect(fbXml).toContain('<a:srcRect t="');
    expect(fbXml).toContain('<a:alpha val="72000"/>');
    expect(fbXml).toContain('name="DeckHeader"');
    expect(fbXml).toContain('name="DeckFooter"');
    expect(fbXml).toContain('name="ProgressBarFill"');
    expect(fbXml).toContain('val="FAF7F2"');
    expect(fbXml).toContain('val="A78BFA"');
    expect(fbXml.indexOf("bg-scrim")).toBeLessThan(fbXml.indexOf('name="AccentBar"'));
    expect(fbXml.indexOf('name="AccentBar"')).toBeLessThan(fbXml.indexOf('name="DeckHeader"'));

    // Slide 6 (timeline) emits native ellipse preset geometry for node dots.
    const tlXml = strFromU8(zip["ppt/slides/slide6.xml"] ?? new Uint8Array());
    expect(tlXml).toContain('prst="ellipse"');

    // Dark theme sets bright high-contrast <a:hlink> color.
    const darkIr = layoutDeck(applyBidiToDeck(parsed), {
      theme: makeTheme("dark"),
      assets: [
        {
          id: "asset-1",
          sourcePath: "./hero.png",
          mimeType: "image/png",
          bytes: SQUARE_PNG,
          widthPx: 800,
          heightPx: 200,
        },
      ],
    });
    const darkBytes = renderPptx(darkIr);
    expect(validateOoxmlBuffer(darkBytes, "p24-dark.pptx").errors).toEqual([]);
    const darkZip = unzipSync(darkBytes);
    expect(strFromU8(darkZip["ppt/theme/theme1.xml"] ?? new Uint8Array())).toContain(
      '<a:hlink><a:srgbClr val="A78BFA"/>',
    );
    // Wide image (800x200) on 16:9 slide crops left/right instead of top/bottom.
    expect(strFromU8(darkZip["ppt/slides/slide4.xml"] ?? new Uint8Array())).toContain(
      '<a:srcRect l="',
    );
  });

  it("rejects dangling internal a:hlinkClick relationships in validateOoxmlBuffer", () => {
    const md = "## X\n";
    const base = unzipSync(
      renderPptx(layoutDeck(applyBidiToDeck(parseDeck(md)), { theme: makeTheme() })),
    );
    const s1 = strFromU8(base["ppt/slides/slide1.xml"] ?? new Uint8Array()).replace(
      "</a:rPr>",
      '<a:hlinkClick r:id="rId999" action="ppaction://hlinksldjump"/></a:rPr>',
    );
    base["ppt/slides/slide1.xml"] = strToU8(s1);
    const res = validateOoxmlBuffer(zipSync(base), "dangling-link.pptx");
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("a:hlinkClick"))).toBe(true);
  });
});
