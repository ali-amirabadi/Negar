import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  latexToOmml,
  renderPptx,
  renderPptxWithDiagnostics,
  validateOoxmlBuffer,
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

describe("latexToOmml (PowerPoint DrawingML OMML)", () => {
  it("converts fraction, summation, limit, matrix, sub/sup, roots, accents, and Persian \\text{} with <a:rPr>", () => {
    const cases = [
      String.raw`\frac{a + b}{c - d}`,
      String.raw`\sum_{i=1}^{n} i^2 = \frac{n(n+1)(2n+1)}{6}`,
      String.raw`\lim_{x \to 0} \frac{\sin x}{x} = 1`,
      String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`,
      String.raw`T_k^2(n) = 2T_{k-1}\left(\frac{n}{2}\right) + \sqrt[3]{8} + \sqrt{x} + \hat{y}`,
      String.raw`f(n) = \begin{cases} 1 & \text{اگر } n \le 1 \\ f(n-1) + f(n-2) & \text{در غیر این صورت} \end{cases}`,
    ];

    for (const latex of cases) {
      const res = latexToOmml(latex, {
        display: true,
        sizePt: 20,
        color: "#1E1B4B",
        persianFont: "Vazirmatn",
        latinFont: "Sora",
      });
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      expect(res.ommlXml).toContain("<m:oMathPara");
      expect(res.ommlXml).toContain("<a:rPr ");
      expect(res.ommlXml).not.toContain("<w:rPr");
    }

    const persianRes = latexToOmml(String.raw`\text{اگر } n \le 1`, {
      display: false,
      sizePt: 18,
      color: "#1E1B4B",
      persianFont: "Vazirmatn",
      latinFont: "Sora",
    });
    expect(persianRes.ok).toBe(true);
    if (persianRes.ok) {
      expect(persianRes.ommlXml).toContain("<m:nor/>");
      expect(persianRes.ommlXml).toContain('lang="fa-IR"');
      expect(persianRes.ommlXml).toContain('typeface="Vazirmatn"');
    }
  });

  it("rejects empty or invalid LaTeX without image fallback", () => {
    expect(
      latexToOmml("   ", {
        display: false,
        sizePt: 16,
        color: "#1E1B4B",
        persianFont: "Vazirmatn",
        latinFont: "Sora",
      }).ok,
    ).toBe(false);
    expect(
      latexToOmml(String.raw`\frac{a}{`, {
        display: false,
        sizePt: 16,
        color: "#1E1B4B",
        persianFont: "Vazirmatn",
        latinFont: "Sora",
      }).ok,
    ).toBe(false);
  });
});

describe("PPTX math integration, animations, overflow, and XML/SVG validation", () => {
  it("renders animated display formulas and bullets containing inline OMML with zero media overlays", () => {
    const md = `## فرمول‌های بومی

- پیچیدگی زمانی برابر با $O(n \\log n)$ است {anim=fade-up click}
- رابطه‌ی بازگشتی $T(n) = 2T(n/2) + n$ دارد {anim=fade with delay=0.2s}

$$ {anim=fade-up click duration=0.6s}
\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}
$$

---

$$
f(n) = \\begin{cases} 1 & \\text{اگر } n \\le 1 \\\\ f(n-1) + f(n-2) & \\text{در غیر این صورت} \\end{cases}
$$
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "math.md" })), {
      theme: makeTheme(),
    });
    const rendered = renderPptxWithDiagnostics(ir);
    expect(rendered.diagnostics).toEqual([]);

    const check = validateOoxmlBuffer(rendered.bytes, "math.pptx");
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
    expect(check.stats.mediaCount).toBe(0);
    expect(check.stats.floatPresetCount).toBeGreaterThanOrEqual(2);
    expect(check.stats.paragraphRangeCount).toBeGreaterThanOrEqual(2);

    const files = unzipSync(rendered.bytes);
    const s1 = strFromU8(files["ppt/slides/slide1.xml"] ?? new Uint8Array());
    expect(s1).toContain("<mc:AlternateContent");
    expect(s1).toContain("<a14:m>");
    expect(s1).toContain("<m:oMathPara");
    expect(s1).toContain("<m:oMath ");
    expect(s1).toContain("<p:bldP");
  });

  it("emits NEG-MATH-001 with line and column for invalid inline/display math and never uses image overlay", () => {
    const md = `## خطای فرمول

فرمول خراب $\\unknowncommand{x}$ وسط متن

$$
\\frac{1}{
$$
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "bad-math.md" })), {
      theme: makeTheme(),
    });
    const rendered = renderPptxWithDiagnostics(ir);
    expect(rendered.diagnostics.length).toBeGreaterThanOrEqual(2);
    expect(rendered.diagnostics.every((d) => d.code === "NEG-MATH-001")).toBe(true);
    expect(rendered.diagnostics[0]?.location.file).toBe("bad-math.md");
    expect(rendered.diagnostics[0]?.location.line).toBeGreaterThanOrEqual(3);
    expect(rendered.diagnostics[0]?.location.column).toBeGreaterThanOrEqual(1);
    const check = validateOoxmlBuffer(rendered.bytes, "bad-math.pptx");
    expect(check.ok).toBe(true);
    expect(check.stats.mediaCount).toBe(0);
  });

  it("detects overflow from tall matrix/cases display math and counts inline math size", () => {
    const tallRows = Array.from({ length: 14 }, (_, i) => `a_${i} & b_${i}`).join(" \\\\ ");
    const wideEq = Array.from({ length: 24 }, (_, i) => `x_{${i}}`).join(" + ");
    const md = `## سرریز فرمول

$$
\\begin{pmatrix} ${tallRows} \\end{pmatrix}
$$

---

$$
${wideEq}
$$
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "math-ov.md" })), {
      theme: makeTheme(),
    });
    expect(ir.diagnostics.some((d) => d.code === "NEG-LAYOUT-001")).toBe(true);
    expect(ir.diagnostics.some((d) => d.code === "NEG-LAYOUT-002")).toBe(true);
  });

  it("regression: validateOoxmlBuffer rejects malformed embedded SVG (duplicate xmlns) and accepts valid SVG", () => {
    const baseIr = layoutDeck(parseDeck("# Ok\n"), { theme: makeTheme() });
    const baseBytes = renderPptx(baseIr);
    const entries = unzipSync(baseBytes);

    // Inject valid SVG -> must pass XML check.
    const validSvg =
      '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>';
    entries["ppt/media/ok.svg"] = strToU8(validSvg);
    const ctXml = strFromU8(entries["[Content_Types].xml"] ?? new Uint8Array()).replace(
      "</Types>",
      '<Default Extension="svg" ContentType="image/svg+xml"/></Types>',
    );
    entries["[Content_Types].xml"] = strToU8(ctXml);
    expect(validateOoxmlBuffer(zipSync(entries), "ok-svg.pptx").ok).toBe(true);

    // Inject malformed SVG with duplicate xmlns (exact P2-0 spike regression).
    const badSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns="http://www.w3.org/2000/svg" width="16" height="16"></svg>';
    entries["ppt/media/bad.svg"] = strToU8(badSvg);
    const badCheck = validateOoxmlBuffer(zipSync(entries), "bad-svg.pptx");
    expect(badCheck.ok).toBe(false);
    expect(
      badCheck.errors.some((e) => e.includes("ppt/media/bad.svg") && e.includes("malformed XML")),
    ).toBe(true);
  });

  it("renders inline OMML inside table cells wrapped in mc:AlternateContent with unique ids", () => {
    const md = `## جدول با فرمول

| الگوریتم | پیچیدگی زمانی | شرط توقف |
| --- | --- | --- |
| مرتب‌سازی ادغامی | $O(n \\log n)$ | $\\text{اگر } n \\le 1$ |
| میانگین کسر | $\\frac{a+b}{c-d}$ | $T(n) = 2T(n/2) + n$ |
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "table-math.md" })), {
      theme: makeTheme(),
    });
    const { bytes, diagnostics } = renderPptxWithDiagnostics(ir);
    expect(diagnostics).toEqual([]);
    const check = validateOoxmlBuffer(bytes, "table-math.pptx");
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
    expect(check.warnings).toEqual([]);

    const slideXml = strFromU8(unzipSync(bytes)["ppt/slides/slide1.xml"] ?? new Uint8Array());
    expect(slideXml).toContain("<mc:AlternateContent");
    expect(slideXml).toContain("<mc:Choice");
    expect(slideXml).toContain("<p:graphicFrame>");
    expect(slideXml).toContain('name="TableFallback_');
    expect(slideXml).toContain("<a:tc>");
    expect(slideXml).toContain("<a14:m><m:oMath");
    expect(slideXml).toContain("<m:f>");
    expect(slideXml).toContain("اگر");
  });

  it("emits exactly one NEG-MATH-001 with file:line for invalid LaTeX inside a table cell", () => {
    const md = `## جدول با خطا

| شرح | فرمول |
| --- | --- |
| خراب | $\\frac{1$ |
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "bad-table-math.md" })), {
      theme: makeTheme(),
    });
    const { bytes, diagnostics } = renderPptxWithDiagnostics(ir);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.code).toBe("NEG-MATH-001");
    expect(diagnostics[0]?.severity).toBe("error");
    expect(diagnostics[0]?.location.file).toBe("bad-table-math.md");
    expect(diagnostics[0]?.location.line).toBe(3);
    expect(validateOoxmlBuffer(bytes, "bad-table-math.pptx").ok).toBe(true);
  });

  it("keeps ordinary dollar prices inside table cells as plain text without OMML wrapper", () => {
    const mdPersian = `---
lang: fa
digits: persian
---

## قیمت در جدول

| مورد | بازه‌ی قیمت |
| --- | --- |
| کتاب | $5 تا $10 |
| جزوه | \\$15 تا \\$20 |
`;
    const irFa = layoutDeck(applyBidiToDeck(parseDeck(mdPersian, { file: "table-price.md" })), {
      theme: makeTheme(),
    });
    const resFa = renderPptxWithDiagnostics(irFa);
    expect(resFa.diagnostics).toEqual([]);
    const slideFa = strFromU8(unzipSync(resFa.bytes)["ppt/slides/slide1.xml"] ?? new Uint8Array());
    expect(slideFa).not.toContain("<mc:AlternateContent");
    expect(slideFa).not.toContain("<a14:m>");
    expect(slideFa).toContain("$۵ تا $۱۰");
    expect(slideFa).toContain("$۱۵ تا $۲۰");
    expect(validateOoxmlBuffer(resFa.bytes, "table-price-fa.pptx").ok).toBe(true);

    const mdLatin = `---
lang: fa
digits: latin
---

## قیمت در جدول

| مورد | بازه‌ی قیمت |
| --- | --- |
| کتاب | $5 تا $10 |
| جزوه | \\$15 تا \\$20 |
`;
    const irEn = layoutDeck(applyBidiToDeck(parseDeck(mdLatin, { file: "table-price-en.md" })), {
      theme: makeTheme(),
    });
    const extractText = (xml: string): string =>
      Array.from(xml.matchAll(/<a:t>([^<]*)<\/a:t>/g), (m) => m[1] ?? "").join("");

    const resEn = renderPptxWithDiagnostics(irEn);
    expect(resEn.diagnostics).toEqual([]);
    const slideEn = strFromU8(unzipSync(resEn.bytes)["ppt/slides/slide1.xml"] ?? new Uint8Array());
    expect(slideEn).not.toContain("<mc:AlternateContent");
    expect(slideEn).not.toContain("<a14:m>");
    expect(extractText(slideEn)).toContain("$5 تا $10");
    expect(extractText(slideEn)).toContain("$15 تا $20");
    expect(validateOoxmlBuffer(resEn.bytes, "table-price-en.pptx").ok).toBe(true);
  });

  it("animates a GFM table containing inline OMML formulas wrapped in mc:AlternateContent", () => {
    const md = `## جدول متحرک با فرمول

| الگوریتم | پیچیدگی |
| --- | --- |
| مرتب‌سازی ادغامی | $O(n \\log n)$ |
| رابطه‌ی بازگشتی | $T(n) = 2T(n/2) + n$ |
{anim=fade-up click duration=0.6s}
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "table-anim-math.md" })), {
      theme: makeTheme(),
    });
    const { bytes, diagnostics } = renderPptxWithDiagnostics(ir);
    expect(diagnostics).toEqual([]);
    const check = validateOoxmlBuffer(bytes, "table-anim-math.pptx");
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
    expect(check.warnings).toEqual([]);
    expect(check.stats.clickEffectCount).toBe(1);
    expect(check.stats.floatPresetCount).toBe(1);

    const slideXml = strFromU8(unzipSync(bytes)["ppt/slides/slide1.xml"] ?? new Uint8Array());
    expect(slideXml).toContain("<mc:AlternateContent");
    expect(slideXml).toContain("<a14:m><m:oMath");
    expect(slideXml).toContain("<p:timing>");
    expect(slideXml).not.toContain("<p:bldP");
    // Ensure <p:spTgt> targets the Choice <p:graphicFrame> cNvPr id (not Fallback).
    const choiceMatch = slideXml.match(
      /<mc:Choice[^>]*><p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="(\d+)"/,
    );
    expect(choiceMatch?.[1]).toBeDefined();
    expect(slideXml).toContain(`<p:spTgt spid="${choiceMatch?.[1]}"/>`);
  });
});
