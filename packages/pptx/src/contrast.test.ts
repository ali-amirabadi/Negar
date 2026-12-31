import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  highlightDeckCode,
  relativeLuminance,
  renderPptx,
  selectShikiThemeForBackground,
} from "./index.ts";

const DARK_CODE_LIGHT_THEME: ThemeTokens = {
  id: "test-light-dark-code",
  name: "Test Light (Dark Code)",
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

const LIGHT_CODE_THEME: ThemeTokens = {
  ...DARK_CODE_LIGHT_THEME,
  id: "test-light-code",
  colors: {
    ...DARK_CODE_LIGHT_THEME.colors,
    codeBackground: "#F8FAFC",
    codeInk: "#0F172A",
  },
  codePalette: {
    ...DARK_CODE_LIGHT_THEME.codePalette,
    background: "#F8FAFC",
    foreground: "#0F172A",
    comment: "#475569",
  },
};

const SAMPLE_DECK = `---
title: تست کنتراست
lang: fa
digits: persian
---

## اسلاید کد اسمبلی

\`\`\`asm
add  $t0, $s1, $s2  // تولید مقدار جدید در t0
sub  $t1, $t0, $s3  // نیاز به t0 در EX
\`\`\`

---

## جمع‌بندی {layout=full-bleed}

پیش‌بینی‌کنندهٔ \`2-bit Branch Predictor\` روی پس‌زمینهٔ تیره.
`;

describe("code syntax highlighting and dark-surface contrast (@negar/pptx)", () => {
  it("selects Shiki theme from codeBackground luminance rather than deck mode", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 5);
    expect(selectShikiThemeForBackground("#1E1B4B")).toBe("github-dark");
    expect(selectShikiThemeForBackground("#161333")).toBe("github-dark");
    expect(selectShikiThemeForBackground("#F8FAFC")).toBe("github-light");
  });

  it("enforces WCAG AA (>= 4.5:1) on Shiki tokens for both dark-code and light-code panels", async () => {
    const parsed = parseDeck(SAMPLE_DECK, { file: "contrast.md" });
    const bidi = applyBidiToDeck(parsed);

    for (const theme of [DARK_CODE_LIGHT_THEME, LIGHT_CODE_THEME]) {
      const ir = await highlightDeckCode(layoutDeck(bidi, { theme }));
      const codeBox = ir.slides[0]?.boxes.find((b) => b.element.kind === "code");
      expect(codeBox?.element.kind).toBe("code");
      if (codeBox?.element.kind !== "code") continue;

      let checkedTokens = 0;
      for (const line of codeBox.element.lines) {
        for (const tok of line.tokens) {
          if (tok.text.trim().length === 0) continue;
          const color = tok.color ?? theme.codePalette.foreground;
          expect(
            contrastRatio(color, theme.colors.codeBackground),
            `theme=${theme.id} token=${JSON.stringify(tok.text)} color=${color}`,
          ).toBeGreaterThanOrEqual(4.5);
          checkedTokens += 1;
        }
      }
      expect(checkedTokens).toBeGreaterThan(0);
    }
  });

  it("uses high-contrast inline code color (#C4B5FD) on dark/full-bleed PPTX slides", async () => {
    const parsed = parseDeck(SAMPLE_DECK, { file: "contrast.md" });
    const bidi = applyBidiToDeck(parsed);
    const ir = await highlightDeckCode(layoutDeck(bidi, { theme: DARK_CODE_LIGHT_THEME }));
    const pptx = renderPptx(ir);
    const files = unzipSync(pptx);
    const slide2 = strFromU8(files["ppt/slides/slide2.xml"] ?? new Uint8Array());
    expect(slide2).toContain('val="C4B5FD"');
    expect(slide2).not.toContain('val="6D4AFF"');
    expect(contrastRatio("#C4B5FD", "#0F0E1A")).toBeGreaterThanOrEqual(4.5);

    const slide1 = strFromU8(files["ppt/slides/slide1.xml"] ?? new Uint8Array());
    // ASM `//` Persian comments must trigger ADR-0002 Method 3 grouped CommentBox.
    expect(slide1).toContain("CommentBox_");
  });
});
