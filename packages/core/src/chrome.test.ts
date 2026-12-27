import { describe, expect, it } from "vitest";
import {
  CHROME_FOOTER_BAND_IN,
  CHROME_HEADER_BAND_IN,
  CHROME_PROGRESS_HEIGHT_IN,
  DEFAULT_SLIDE_SIZES,
  layoutDeck,
  parseDeck,
  type ThemeTokens,
} from "./index.ts";

function makeTheme(): ThemeTokens {
  return {
    id: "test",
    name: "Test",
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

describe("P2-3 slide chrome metadata, overrides, and overflow reservation", () => {
  it("parses header/footer/logo/progressBar and per-slide overrides with validation", () => {
    const md = `---
header: "ساختمان داده"
footer: "{{author}} | {{slide}}/{{total}}"
logo: ./assets/mock-logo.png
progressBar: true
---

# عنوان {.title-slide}

---

## عادی

متن

---

## بدون هدر {header=false logo=false}

متن

---

## بدون هیچ {no-chrome}

متن

---

## عنوان با chrome اجباری {.title-slide chrome=true}

---

پاراگراف {header=false}
`;
    const parsed = parseDeck(md, { file: "chrome.md" });
    expect(parsed.metadata.header).toBe("ساختمان داده");
    expect(parsed.metadata.footer).toBe("{{author}} | {{slide}}/{{total}}");
    expect(parsed.metadata.logo).toBe("./assets/mock-logo.png");
    expect(parsed.metadata.progressBar).toBe(true);
    expect(
      parsed.diagnostics.some((d) => d.code === "NEG-PARSE-005" && d.severity === "warning"),
    ).toBe(true);

    const ir = layoutDeck(parsed, { theme: makeTheme() });
    expect(ir.slides[0]?.chrome).toEqual({
      header: false,
      footer: false,
      logo: false,
      progress: false,
    });
    expect(ir.slides[1]?.chrome).toEqual({
      header: true,
      footer: true,
      logo: true,
      progress: true,
    });
    expect(ir.slides[2]?.chrome).toEqual({
      header: false,
      footer: true,
      logo: false,
      progress: true,
    });
    expect(ir.slides[3]?.chrome).toEqual({
      header: false,
      footer: false,
      logo: false,
      progress: false,
    });
    expect(ir.slides[4]?.chrome).toEqual({
      header: true,
      footer: true,
      logo: true,
      progress: true,
    });

    // Content slide reserves space below header band and above footer+progress bands.
    const s1FirstBox = ir.slides[1]?.boxes[0];
    expect(s1FirstBox?.rect.y).toBeGreaterThanOrEqual(CHROME_HEADER_BAND_IN + 0.19);
    const s3FirstBox = ir.slides[3]?.boxes[0];
    expect(s3FirstBox?.rect.y).toBe(0.6);

    // Invalid progressBar type and invalid boolean slide attr emit clear errors.
    const bad = parseDeck("---\nprogressBar: maybe\n---\n\n## X {chrome=yep}\n", {
      file: "bad.md",
    });
    expect(bad.diagnostics.some((d) => d.code === "NEG-PARSE-002")).toBe(true);
    expect(bad.diagnostics.some((d) => d.code === "NEG-PARSE-005" && d.severity === "error")).toBe(
      true,
    );
  });

  it("reserves reduced vertical space for overflow detection when chrome is enabled", () => {
    const theme = makeTheme();
    const lines = Array.from({ length: 12 }, (_, i) => `- مورد شماره ${i + 1}`).join("\n");
    const withoutChrome = layoutDeck(parseDeck(`## تست\n\n${lines}\n`), { theme });
    const withChrome = layoutDeck(
      parseDeck(`---\nheader: "H"\nfooter: "F"\nprogressBar: true\n---\n\n## تست\n\n${lines}\n`),
      { theme },
    );

    const noChromeBox = withoutChrome.slides[0]?.boxes[1];
    const chromeBox = withChrome.slides[0]?.boxes[1];
    expect(noChromeBox?.overflow).toBeUndefined();
    expect(chromeBox?.rect.y).toBeGreaterThan(noChromeBox?.rect.y ?? 0);
    // Available height shrinks by extra top + bottom chrome reservation.
    expect(CHROME_FOOTER_BAND_IN + CHROME_PROGRESS_HEIGHT_IN).toBeGreaterThan(0.5);
    const withMaxOverflow = layoutDeck(
      parseDeck(
        `---\nheader: "H"\nfooter: "F"\nprogressBar: true\n---\n\n## تست\n\n${Array.from(
          { length: 14 },
          (_, i) => `- مورد ${i + 1}`,
        ).join("\n")}\n`,
      ),
      { theme },
    );
    expect(withMaxOverflow.diagnostics.some((d) => d.code === "NEG-LAYOUT-001")).toBe(true);
  });
});
