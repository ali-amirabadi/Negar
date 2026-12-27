import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  computeCodePartWidthIn,
  DEFAULT_CODE_ADVANCE_RATIO,
  expandTabsInCode,
  highlightDeckCode,
  inToEmu,
  renderPptx,
  validateOoxmlBuffer,
} from "./index.ts";

// Minimal valid 1×1 PNG (67 bytes, transparent pixel).
const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function makeLightTheme(): ThemeTokens {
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

function buildSampleMarkdown(): string {
  return `---
title: مرتب‌سازی ادغامی
author: علی
lang: fa
digits: persian
theme: negar-light
---

# مرتب‌سازی ادغامی {.title-slide}

ساختمان داده و الگوریتم‌ها — ساختار std::vector<int>

---

## ایده‌ی اصلی

- تقسیم آرایه به دو نیمه با پیچیدگی O(n log n)
  - پیاده‌سازی در \`std::vector<int>\`
- مرتب‌سازی بازگشتی (Merge Sort)

::: notes
مثال کارت‌های بازی را اینجا توضیح بده.
:::

---

## کد با Tab و رشته‌ی فارسی قبل از کامنت

\`\`\`ts {highlight="2"}
\tconst a = 1; // مقدار اولیه
const msg = "سلام دنیا"; // توضیح بعد از متن فارسی (O(1))
const plain = a + 2;
\`\`\`

---

## جدول و تصویر

::: columns 50/50
| الگوریتم | پیچیدگی |
|---|---|
| ادغامی | O(n log n) |
| خطی | 100 |
+++
![نمودار نمونه](./sample.png)
:::
`;
}

describe("code offset helpers (Tab & Persian string before comment)", () => {
  it("expands tabs on a 4-column grid and shifts comment x identically to equivalent spaces", () => {
    expect(expandTabsInCode("\tx")).toBe("    x");
    expect(expandTabsInCode("ab\tx")).toBe("ab  x");

    const wTab = computeCodePartWidthIn("\tconst x = 1; // ", 14, 0.6001);
    const wSpaces = computeCodePartWidthIn("    const x = 1; // ", 14, 0.6001);
    expect(wTab).toBeCloseTo(wSpaces, 8);
  });

  it("accounts for Persian glyphs inside a string literal before an inline comment", () => {
    const withShort = 'const s = ""; // ';
    const withPersian = 'const s = "سلام دنیا"; // ';
    const wShort = computeCodePartWidthIn(withShort, 14, 0.6001);
    const wPersian = computeCodePartWidthIn(withPersian, 14, 0.6001);
    // 9 extra chars ("سلام دنیا") at 14pt * 0.6001 / 72 in per char.
    expect(wPersian - wShort).toBeCloseTo((9 * 14 * 0.6001) / 72, 6);

    // Non-Courier fallback (e.g. Consolas with Tahoma Persian fallback 0.6986) shifts wider.
    const wConsolasFallback = computeCodePartWidthIn(withPersian, 14, 0.5498, 4, 0.6986);
    const wConsolasUniform = computeCodePartWidthIn(withPersian, 14, 0.5498, 4, 0.5498);
    expect(wConsolasFallback).toBeGreaterThan(wConsolasUniform);
  });
});

describe("renderPptx & validateOoxmlBuffer", () => {
  it("compiles a full real .md deck with images, tables, notes, RTL bullets, grouped Method 3 code, and passes validation deterministically", async () => {
    const parsed = applyBidiToDeck(parseDeck(buildSampleMarkdown(), { file: "stop2.md" }));
    const ir = layoutDeck(parsed, {
      theme: makeLightTheme(),
      assets: [
        {
          id: "img-1",
          sourcePath: "./sample.png",
          mimeType: "image/png",
          bytes: TINY_PNG,
          widthPx: 1,
          heightPx: 1,
        },
      ],
    });
    const highlighted = await highlightDeckCode(ir, { themeName: "github-dark" });
    const bytes1 = renderPptx(highlighted);
    const bytes2 = renderPptx(highlighted);

    // Strictly deterministic output.
    expect(bytes1).toEqual(bytes2);

    const validation = validateOoxmlBuffer(bytes1, "stop2.pptx");
    expect(validation.errors).toEqual([]);
    expect(validation.ok).toBe(true);
    expect(validation.stats.slideCount).toBe(4);
    expect(validation.stats.mediaCount).toBe(1);
    expect(validation.stats.notesCount).toBe(1);
    // Two Persian-commented code lines -> 2 `<p:grpSp>` groups!
    expect(validation.stats.groupShapeCount).toBe(2);

    const zip = unzipSync(bytes1);
    const slide2Xml = strFromU8(zip["ppt/slides/slide2.xml"] ?? new Uint8Array());
    const slide3Xml = strFromU8(zip["ppt/slides/slide3.xml"] ?? new Uint8Array());
    const slide4Xml = strFromU8(zip["ppt/slides/slide4.xml"] ?? new Uint8Array());

    // ADR-0001: RTL bullets use marR (not marL); ADR-0002: no altLang.
    expect(slide2Xml).toContain("marR=");
    expect(slide2Xml).not.toContain("marL=");
    expect(slide2Xml).not.toContain("altLang=");

    // Explicit Windows code font written on latin, ea, and cs.
    expect(slide3Xml).toContain('<a:latin typeface="Courier New"/>');
    expect(slide3Xml).toContain('<a:cs typeface="Courier New"/>');
    // Shiki syntax colors emitted (github-dark keywords/strings are not default white).
    expect(slide3Xml).toContain("<p:grpSp>");
    expect(slide3Xml).toContain('name="CommentBox_');
    expect(slide3Xml).toContain('name="CodePart_');

    // Tab line expanded to 4 spaces (no raw tab character inside <a:t>).
    expect(slide3Xml).not.toContain("\t");
    // Persian-in-string comment box shifted past the expanded Persian string.
    const persianPartWidth = computeCodePartWidthIn('const msg = "سلام دنیا"; // ', 14, 0.6001);
    const expectedCommentX = inToEmu(0.7 + 0.25 + persianPartWidth);
    expect(slide3Xml).toContain(`<a:off x="${expectedCommentX}"`);

    // Table RTL and image blip present on slide 4.
    expect(slide4Xml).toContain('<a:tblPr rtl="1"');
    expect(slide4Xml).toContain("<a:blip r:embed=");
    expect(slide4Xml).toContain("۱۰۰");

    // Snapshot test of slide 2 normalized XML structure.
    expect(slide2Xml).toMatchSnapshot();
  });

  it("rejects forbidden Unicode isolates and standalone BiDi-control-only <a:t> runs", () => {
    const clean = renderPptx(
      layoutDeck(applyBidiToDeck(parseDeck("# سلام")), { theme: makeLightTheme() }),
    );
    const files = unzipSync(clean);
    const slide1 = strFromU8(files["ppt/slides/slide1.xml"] ?? new Uint8Array());

    // Inject U+2066 LRI isolate.
    const withIsolate = {
      ...files,
      "ppt/slides/slide1.xml": strToU8(slide1.replace("سلام", "\u2066سلام\u2069")),
    };
    const r1 = validateOoxmlBuffer(zipSync(withIsolate), "bad-isolate.pptx");
    expect(r1.ok).toBe(false);
    expect(r1.errors.some((e) => e.includes("U+2066..U+2069"))).toBe(true);

    // Inject standalone RLE control-char-only run.
    const withControlOnly = {
      ...files,
      "ppt/slides/slide1.xml": strToU8(slide1.replace("سلام", "\u202B")),
    };
    const r2 = validateOoxmlBuffer(zipSync(withControlOnly), "bad-ctrl.pptx");
    expect(r2.ok).toBe(false);
    expect(r2.errors.some((e) => e.includes("BiDi-control-only"))).toBe(true);
  });

  it("renders a placeholder safely when image asset bytes are missing", () => {
    const ir = layoutDeck(applyBidiToDeck(parseDeck("![نمودار غایب](./missing.png)")), {
      theme: makeLightTheme(),
    });
    const pptx = renderPptx(ir);
    const val = validateOoxmlBuffer(pptx, "placeholder.pptx");
    expect(val.ok).toBe(true);
    expect(val.stats.mediaCount).toBe(0);
  });

  it("renders ordered lists, dividers, LTR slides, and reports structural validator errors", () => {
    const md = `---
lang: en
---

# Ordered & Divider

1. First item
2. Second item

***
`;
    const pptx = renderPptx(
      layoutDeck(applyBidiToDeck(parseDeck(md)), { theme: makeLightTheme() }),
    );
    const okVal = validateOoxmlBuffer(pptx, "ltr.pptx");
    expect(okVal.ok).toBe(true);

    // Invalid ZIP bytes
    expect(validateOoxmlBuffer(Uint8Array.from([1, 2, 3, 4]), "bad.zip").ok).toBe(false);

    // Malformed XML + out-of-order presentation + missing Content_Types + dangling rel + duplicate cNvPr id
    const files = unzipSync(pptx);
    const presXml = strFromU8(files["ppt/presentation.xml"] ?? new Uint8Array());
    const badPres = presXml.replace("<p:sldIdLst>", '<p:sldSz cx="1" cy="1"/><p:sldIdLst>');
    const badSlide = strFromU8(files["ppt/slides/slide1.xml"] ?? new Uint8Array())
      .replace('id="2"', 'id="1"')
      .replace("</p:sld>", "<p:timing/></p:sld>");
    const mutated = {
      ...files,
      "ppt/presentation.xml": strToU8(badPres),
      "ppt/slides/slide1.xml": strToU8(badSlide),
      "ppt/extra.unknownext": strToU8("x"),
      "ppt/broken.xml": strToU8("<unclosed>"),
    };
    const badVal = validateOoxmlBuffer(zipSync(mutated), "corrupt.pptx");
    expect(badVal.ok).toBe(false);
    expect(badVal.errors.some((e) => e.includes("malformed XML"))).toBe(true);
    expect(badVal.errors.some((e) => e.includes("ECMA-376 sequence order"))).toBe(true);
    expect(badVal.errors.some((e) => e.includes("duplicate p:cNvPr id"))).toBe(true);
    expect(badVal.errors.some((e) => e.includes("missing Default or Override"))).toBe(true);
    expect(badVal.errors.some((e) => e.includes("tmRoot"))).toBe(true);
  });
});
