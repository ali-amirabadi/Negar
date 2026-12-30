import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { describe, expect, it } from "vitest";
import { renderHtml } from "./index.ts";

const LIGHT_THEME: ThemeTokens = {
  id: "test-light",
  name: "Test Light",
  mode: "light",
  rtlMirror: true,
  slideSize: { widthIn: 13.333, heightIn: 7.5 },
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
  codePalette: {
    background: "#1E1B4B",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C084FC",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#F9A8D4",
    operator: "#CBD5E1",
    punctuation: "#94A3B8",
  },
};

const DARK_THEME: ThemeTokens = {
  ...LIGHT_THEME,
  id: "test-dark",
  name: "Test Dark",
  mode: "dark",
  colors: {
    ...LIGHT_THEME.colors,
    background: "#0F0E1A",
    surface: "#1B1930",
    ink: "#FAF7F2",
    inkMuted: "#A5A0B8",
    border: "#322F4D",
  },
};

describe("HTML Mermaid SVG rendering", () => {
  it("renders offline inline SVG flowchart and sequence with unique marker ids and XSS stripping", () => {
    const md = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "## نمودارها",
      "",
      "```mermaid",
      "flowchart RL",
      '    subgraph G["گروه"]',
      "        direction RL",
      '        A["<script>alert(1)</script>شروع"] --> B{"شرط؟"}',
      "    end",
      '    B -->|"بله"| C(("پایان"))',
      "```",
      "",
      "---",
      "",
      "::: mermaid",
      "sequenceDiagram",
      "    participant C as کلاینت",
      "    participant S as سرور",
      "    C->>S: درخواست",
      "    S->>S: پردازش",
      "    Note over C,S: کش",
      "    S-->>C: پاسخ",
      ":::",
    ].join("\n");

    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "d.md" })), { theme: LIGHT_THEME });
    const html = renderHtml(ir);
    expect(html).toContain('class="negar-diagram"');
    expect(html).toContain("<polygon ");
    expect(html).toContain("<ellipse ");
    expect(html).toContain("stroke-dasharray=");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toMatch(/href="https?:\/\//);
    expect(html).toContain("negar-arr-end-");
    expect(html).toContain("negar-seq-solid-");

    const darkHtml = renderHtml(
      layoutDeck(applyBidiToDeck(parseDeck(md, { file: "d.md" })), { theme: DARK_THEME }),
    );
    expect(darkHtml).toContain("#451A03");
    expect(darkHtml).toContain("#422006");
  });
});
