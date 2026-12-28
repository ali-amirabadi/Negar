import { applyBidiToDeck, LRI, PDI } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { describe, expect, it } from "vitest";
import { buildHtmlAnimationSchedule, renderHtml } from "./index.ts";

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

describe("buildHtmlAnimationSchedule", () => {
  it("matches PPTX click/with/after beat offsets and autoStart behavior", () => {
    const groups = buildHtmlAnimationSchedule([
      {
        id: "1",
        targetId: "a",
        effect: "fade",
        from: "bottom",
        trigger: "click",
        delayMs: 0,
        durationMs: 600,
        order: 0,
      },
      {
        id: "2",
        targetId: "b",
        effect: "fade",
        trigger: "with",
        delayMs: 200,
        durationMs: 500,
        order: 1,
      },
      {
        id: "3",
        targetId: "c",
        effect: "fly",
        from: "right",
        trigger: "after",
        delayMs: 400,
        durationMs: 500,
        order: 2,
      },
      {
        id: "4",
        targetId: "d",
        effect: "appear",
        trigger: "click",
        delayMs: 0,
        durationMs: 0,
        order: 3,
      },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]?.autoStart).toBe(false);
    expect(groups[0]?.effects.map((e) => [e.targetId, e.startOffsetMs, e.durationMs])).toEqual([
      ["a", 0, 600],
      ["b", 200, 500],
      ["c", 1100, 500],
    ]);
    expect(groups[1]?.effects).toEqual([
      { targetId: "d", effect: "appear", startOffsetMs: 0, durationMs: 0 },
    ]);

    const auto = buildHtmlAnimationSchedule([
      {
        id: "1",
        targetId: "x",
        effect: "fade",
        trigger: "after",
        delayMs: 100,
        durationMs: 300,
        order: 0,
      },
    ]);
    expect(auto[0]?.autoStart).toBe(true);
    expect(auto[0]?.effects[0]?.startOffsetMs).toBe(100);
  });
});

describe("renderHtml", () => {
  it("emits offline single-file HTML with Unicode isolates, embedded data URI, RTL/LTR separation, and zero external URLs", () => {
    const md = `---
title: ارائه‌ی تست </script>
lang: fa
digits: persian
transition: fade
---

# مرتب‌سازی ادغامی {.title-slide}

ساختار std::vector<int> و پیچیدگی O(n log n)

---

## بولت‌ها و کد {transition=push-left}

- مورد اول {anim=fade-up click duration=0.6s}
- مورد دوم {anim=fade with delay=0.2s duration=0.5s}
  - زیرمورد **مهم** *کج* ~~خط‌خورده~~ \`code\` [لینک](https://negar.dev)

\`\`\`java {anim=fade-up click highlight="1"}
\tString msg = "سلام"; // توضیح O(1)
\`\`\`

| ستون | مقدار |
|---|---|
| ادغامی | 100 |

![نمودار](./fig.png)

![غایب](./missing.png)

***

::: notes
یادداشت <script>alert(1)</script>
:::
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "test.md" })), {
      theme: makeTheme(),
      assets: [
        {
          id: "img-1",
          sourcePath: "./fig.png",
          mimeType: "image/png",
          bytes: TINY_PNG,
          widthPx: 1,
          heightPx: 1,
        },
      ],
    });
    const html1 = renderHtml(ir);
    const html2 = renderHtml(ir);
    expect(html1).toBe(html2);

    // Zero external resources (no <link>, no <script src>, no external <img src>).
    expect(html1).not.toMatch(/<script[^>]+src=/i);
    expect(html1).not.toMatch(/<link[^>]+href=/i);
    expect(html1).not.toMatch(/<img[^>]+src="https?:/i);

    // ADR-0002: HTML output keeps Unicode Directional Isolates.
    expect(html1).toContain(`${LRI}std::vector&lt;int&gt;${PDI}`);

    // XSS safety: closing script tag escaped inside JSON and title.
    expect(html1).toContain("ارائه‌ی تست &lt;/script&gt;");
    expect(html1).not.toContain("<script>alert(1)</script>");
    expect(html1).toContain("\\u003cscript\\u003e");

    // Offline PNG data URI embedded + missing asset placeholder rendered.
    expect(html1).toContain("data:image/png;base64,");
    // Print stylesheet & step-mode hook for P2-6 PDF export.
    expect(html1).toContain("@media print{");
    expect(html1).toContain('body.negar-pdf-step-mode [data-anim-state="hidden"]');
    // Scaling, counter isolation/Persian digits, and initialSlide/gotoSlide API.
    expect(html1).toContain(".negar-stage{flex:0 0 auto;");
    expect(html1).toContain("ResizeObserver");
    expect(html1).toContain('id="negar-counter" dir="ltr" style="unicode-bidi:isolate"');
    expect(html1).toContain("۱ /");
    expect(html1).toContain("__negarGoToSlide");
    const slide2Start = renderHtml(ir, { initialSlide: 1 });
    expect(slide2Start).toContain('"initialSlide":1');
    const latinIr = {
      ...ir,
      metadata: { ...ir.metadata, digits: "latin" as const, lang: "en" as const },
    };
    expect(renderHtml(latinIr)).toContain(">1 / ");
    expect(html1).toContain("negar-image-placeholder");

    // Tabs expanded inside code block and bullet animations wired per <li>.
    expect(html1).toContain("    String msg = &quot;سلام&quot;;");
    expect(html1).toContain('class="negar-li"');
    expect(html1).toContain('data-anim-state="hidden"');

    // Empty deck renders safely.
    const emptyHtml = renderHtml(layoutDeck(parseDeck("   "), { theme: makeTheme() }));
    expect(emptyHtml).toContain("Empty deck");
  });

  it("rejects non-image asset MIME types and falls back to a safe placeholder", () => {
    const md = "![bad](./bad.html)\n";
    const ir = layoutDeck(parseDeck(md, { file: "mime.md" }), {
      theme: makeTheme(),
      assets: [
        {
          id: "bad-1",
          sourcePath: "./bad.html",
          mimeType: "text/html",
          bytes: Uint8Array.from([60, 115, 99, 114, 105, 112, 116, 62]),
        },
      ],
    });
    const html = renderHtml(ir);
    expect(html).not.toContain("data:text/html");
    expect(html).toContain("negar-image-placeholder");
  });

  it("renders shapes, dividers, highlighted code tokens, and 1-byte/2-byte base64 payloads", () => {
    const baseIr = layoutDeck(
      parseDeck(
        `## کد و شکل

\`\`\`js
const x = 1;
\`\`\`

![یک](a.png)

![دو](b.png)
`,
        { file: "extra.md" },
      ),
      {
        theme: makeTheme(),
        assets: [
          {
            id: "a-1",
            sourcePath: "a.png",
            mimeType: "image/png",
            bytes: Uint8Array.from([0xab]),
          },
          {
            id: "b-1",
            sourcePath: "b.png",
            mimeType: "image/png",
            bytes: Uint8Array.from([0xab, 0xcd]),
          },
        ],
      },
    );
    const slide = baseIr.slides[0];
    expect(slide).toBeDefined();
    if (!slide) return;
    slide.boxes.push(
      {
        id: "box-div-1",
        element: {
          id: "div-1",
          kind: "shape",
          shape: "divider",
          fill: "#6D4AFF",
          location: { file: "extra.md", line: 1, column: 1 },
        },
        rect: { x: 0.7, y: 5.5, w: 11, h: 0.05 },
        zIndex: 5,
      },
      {
        id: "box-rect-1",
        element: {
          id: "rect-1",
          kind: "shape",
          shape: "rounded-rect",
          fill: "#FFFFFF",
          stroke: "#DDD6CC",
          strokeWidthPt: 2,
          location: { file: "extra.md", line: 1, column: 1 },
        },
        rect: { x: 0.7, y: 5.7, w: 2, h: 0.5 },
        zIndex: 4,
      },
    );
    const codeBox = slide.boxes.find((b) => b.element.kind === "code");
    if (codeBox?.element.kind === "code" && codeBox.element.lines[0]) {
      codeBox.element.lines[0].tokens = [
        { text: "\tconst ", color: "#C084FC", bold: true, italic: true },
        { text: "x = 1;", color: "#F8FAFC" },
      ];
    }

    const html = renderHtml(baseIr);
    expect(html).toContain("data:image/png;base64,qw==");
    expect(html).toContain("data:image/png;base64,q80=");
    expect(html).toContain("negar-divider");
    expect(html).toContain("negar-shape");
    expect(html).toContain("font-weight:700;font-style:italic");
  });

  it("renders inline and display LaTeX math offline as native MathML without external assets", () => {
    const md = `## ریاضی آفلاین

پیچیدگی $O(n \\log n)$ است.

$$
\\frac{a + b}{c - d}
$$
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "math.md" })), {
      theme: makeTheme(),
    });
    const html = renderHtml(ir);
    expect(html).toContain("negar-math-inline");
    expect(html).toContain("negar-math-display");
    expect(html).toContain("<math");
    expect(html).toContain("<mfrac>");
    expect(html).not.toMatch(/<link[^>]+href=/i);
    expect(html).not.toMatch(/<script[^>]+src=/i);

    const badIr = layoutDeck(parseDeck("$$\\frac{a}{$$"), { theme: makeTheme() });
    const badHtml = renderHtml(badIr);
    expect(badHtml).toContain("negar-math-error");
  });

  it("renders header, footer, logo, and directional progress bar respecting chrome overrides", () => {
    const md = `---
lang: en
dir: ltr
digits: latin
header: "Course Header"
footer: "Slide {{slide}} of {{total}}"
logo: ./logo.svg
progressBar: true
---

# Title {.title-slide}

---

## Body

---

## Clean {chrome=false}
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "chrome-en.md" })), {
      theme: makeTheme(),
      assets: [
        {
          id: "deck-logo",
          sourcePath: "./logo.svg",
          mimeType: "image/svg+xml",
          bytes: Uint8Array.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', (ch) =>
            ch.charCodeAt(0),
          ),
        },
      ],
    });
    const html = renderHtml(ir);
    expect(html).toContain("Course Header");
    expect(html).toContain("Slide 2 of 3");
    expect(html).toContain("data:image/svg+xml;base64,");
    expect(html).toContain("left:0;width:66.67%");
    expect(html.match(/class="negar-progress-track"/g)).toHaveLength(1);
    expect(html.match(/class="negar-header"/g)).toHaveLength(1);
  });
});
