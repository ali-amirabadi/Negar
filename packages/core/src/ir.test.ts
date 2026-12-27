import { describe, expect, it } from "vitest";
import {
  createDiagnostic,
  DEFAULT_SLIDE_SIZES,
  type DeckIR,
  hasErrors,
  slideSizeForAspectRatio,
  type ThemeTokens,
  validateDeckIR,
  validateTheme,
} from "./index.ts";

function makeSampleTheme(): ThemeTokens {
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
      titleSizePt: 40,
      subtitleSizePt: 22,
      headingSizePt: 28,
      bodySizePt: 18,
      codeSizePt: 14,
      tableSizePt: 14,
      captionSizePt: 12,
      lineHeight: 1.4,
      codeLineHeight: 1.35,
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
      boxPaddingIn: 0.2,
      bulletIndentIn: 0.35,
      cornerRadiusIn: 0.08,
    },
    rtlMirror: true,
  };
}

function makeSampleDeckIR(): DeckIR {
  return {
    irVersion: "1",
    metadata: {
      title: "مرتب‌سازی ادغامی",
      author: "علی",
      lang: "fa",
      dir: "rtl",
      digits: "persian",
      theme: "negar-light",
      aspectRatio: "16:9",
      transition: { type: "fade", durationMs: 400 },
    },
    theme: makeSampleTheme(),
    fonts: [
      { family: "Vazirmatn", role: "persian", weight: 400, style: "normal" },
      { family: "Courier New", role: "code", weight: 400, style: "normal" },
    ],
    assets: [
      {
        id: "img-1",
        sourcePath: "./diagram.png",
        mimeType: "image/png",
        bytes: new Uint8Array([137, 80, 78, 71]),
        widthPx: 640,
        heightPx: 480,
      },
    ],
    slides: [
      {
        id: "slide-1",
        index: 0,
        layout: "content",
        dir: "rtl",
        transition: { type: "fade", durationMs: 350 },
        notes: "اینجا مثال کارت‌های بازی را توضیح بده.",
        columnRatios: [60, 40],
        boxes: [
          {
            id: "box-1",
            rect: { x: 0.7, y: 0.6, w: 11.933, h: 0.9 },
            zIndex: 1,
            zone: "title",
            element: {
              id: "el-h1",
              kind: "heading",
              level: 2,
              paragraph: {
                id: "p-h1",
                dir: "rtl",
                spans: [
                  {
                    text: "الگوریتم Merge Sort",
                    runs: [
                      { text: "الگوریتم ", lang: "fa-IR", dir: "rtl" },
                      { text: "Merge Sort", lang: "en-US", dir: "ltr" },
                    ],
                  },
                ],
              },
              location: { line: 10, column: 1 },
            },
          },
          {
            id: "box-2",
            rect: { x: 0.7, y: 1.7, w: 6.5, h: 2.0 },
            zIndex: 2,
            zone: "col-0",
            element: {
              id: "el-list",
              kind: "list",
              ordered: false,
              dir: "rtl",
              items: [
                {
                  id: "li-1",
                  paragraph: {
                    id: "p-li-1",
                    dir: "rtl",
                    spans: [{ text: "تقسیم آرایه به دو نیمه" }],
                  },
                  children: [
                    {
                      id: "el-sublist",
                      kind: "list",
                      ordered: true,
                      start: 1,
                      dir: "rtl",
                      items: [
                        {
                          id: "li-1-1",
                          paragraph: {
                            id: "p-li-1-1",
                            dir: "rtl",
                            spans: [{ text: "پیچیدگی O(n log n)" }],
                          },
                          location: { line: 13, column: 3 },
                        },
                      ],
                      location: { line: 13, column: 3 },
                    },
                  ],
                  animation: {
                    effect: "fade",
                    trigger: "click",
                    delayMs: 0,
                    durationMs: 300,
                  },
                  location: { line: 12, column: 1 },
                },
              ],
              location: { line: 12, column: 1 },
            },
          },
          {
            id: "box-3",
            rect: { x: 7.4, y: 1.7, w: 5.2, h: 1.5 },
            zIndex: 3,
            zone: "col-1",
            element: {
              id: "el-code",
              kind: "code",
              language: "ts",
              code: "const mid = (lo + hi) >> 1; // میانه آرایه",
              dir: "ltr",
              lines: [
                {
                  lineNumber: 1,
                  raw: "const mid = (lo + hi) >> 1; // میانه آرایه",
                  tokens: [
                    { text: "const", color: "#C084FC" },
                    { text: " mid = (lo + hi) >> 1; ", color: "#F8FAFC" },
                    { text: "// میانه آرایه", color: "#94A3B8", commentKind: "inline" },
                  ],
                  comment: {
                    prefix: "// ",
                    text: "میانه آرایه",
                    hasPersian: true,
                    startCharIndex: 28,
                    runs: [{ text: "میانه آرایه", lang: "fa-IR", dir: "rtl" }],
                  },
                },
              ],
              location: { line: 16, column: 1 },
            },
          },
        ],
        animations: [
          {
            id: "anim-1",
            targetId: "li-1",
            effect: "fly",
            trigger: "click",
            delayMs: 0,
            durationMs: 400,
            from: "bottom",
            order: 0,
          },
        ],
        location: { line: 9, column: 1, endLine: 20, endColumn: 1 },
      },
    ],
    diagnostics: [],
  };
}

describe("diagnostics helpers", () => {
  it("creates structured diagnostics and detects error severity", () => {
    const warn = createDiagnostic(
      "NEG-LAYOUT-001",
      "warning",
      "Text may overflow box height.",
      { line: 14, column: 2 },
      "Reduce font size or split slide.",
    );
    const err = createDiagnostic(
      "NEG-PARSE-001",
      "error",
      "Unclosed directive block.",
      { line: 22, column: 1 },
      "Add closing ':::' line.",
    );

    expect(hasErrors([warn])).toBe(false);
    expect(hasErrors([warn, err])).toBe(true);
  });
});

describe("ThemeSchema", () => {
  it("accepts a valid theme and computes aspect-ratio sizes", () => {
    expect(slideSizeForAspectRatio("4:3")).toEqual({ widthIn: 10, heightIn: 7.5 });
    const result = validateTheme(makeSampleTheme());
    expect(result.ok).toBe(true);
  });

  it("rejects invalid hex colors, non-kebab ids, and excessive margins with NEG-THEME-001", () => {
    const bad = makeSampleTheme();
    const invalid = {
      ...bad,
      id: "Negar Light",
      colors: { ...bad.colors, primary: "purple" },
      spacing: {
        ...bad.spacing,
        marginLeftIn: 8,
        marginRightIn: 8,
        marginTopIn: 5,
        marginBottomIn: 5,
      },
    };

    const result = validateTheme(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics.length).toBeGreaterThanOrEqual(3);
      for (const d of result.diagnostics) {
        expect(d.code).toBe("NEG-THEME-001");
        expect(d.severity).toBe("error");
        expect(d.suggestion.length).toBeGreaterThan(0);
      }
    }
  });

  it("rejects explicit undefined on exactOptional fields and unknown keys", () => {
    const bad = {
      ...makeSampleTheme(),
      typography: {
        ...makeSampleTheme().typography,
        codeFontAdvanceRatio: undefined,
      },
      extra: true,
    };

    const result = validateTheme(bad);
    expect(result.ok).toBe(false);
  });
});

describe("DeckIRSchema", () => {
  it("accepts a valid Deck IR with Persian prose, nested lists, code comments, assets, and animations", () => {
    const result = validateDeckIR(makeSampleDeckIR());
    expect(result.ok).toBe(true);
  });

  it("rejects RTL code blocks, wrong irVersion, and invalid diagnostic codes", () => {
    const deck = makeSampleDeckIR();
    const firstSlide = deck.slides[0];
    if (!firstSlide) {
      throw new Error("Expected sample slide");
    }
    const invalid = {
      ...deck,
      irVersion: "2",
      diagnostics: [
        {
          code: "BAD",
          severity: "error",
          message: "oops",
          location: { line: 0, column: 1 },
          suggestion: "fix it",
        },
      ],
      slides: [
        {
          ...firstSlide,
          boxes: firstSlide.boxes.map((box) =>
            box.element.kind === "code" ? { ...box, element: { ...box.element, dir: "rtl" } } : box,
          ),
        },
      ],
    };

    const result = validateDeckIR(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics.every((d) => d.code === "NEG-IR-001")).toBe(true);
      expect(result.diagnostics.length).toBeGreaterThanOrEqual(3);
    }

    const rootInvalid = validateDeckIR("not-an-object");
    expect(rootInvalid.ok).toBe(false);
    if (!rootInvalid.ok) {
      expect(rootInvalid.diagnostics[0]?.message).toContain("'deck'");
    }
  });
});
