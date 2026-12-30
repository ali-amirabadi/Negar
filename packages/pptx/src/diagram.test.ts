import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { renderPptxWithDiagnostics, validateOoxmlBuffer } from "./index.ts";
import { buildConnectorXml, sideToConnectionIndex } from "./render-diagram.ts";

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

describe("PPTX Mermaid rendering", () => {
  it("maps 8-site ellipse indices and 4-site rect/diamond indices", () => {
    expect(sideToConnectionIndex("top", "ellipse")).toBe(0);
    expect(sideToConnectionIndex("left", "ellipse")).toBe(2);
    expect(sideToConnectionIndex("bottom", "ellipse")).toBe(4);
    expect(sideToConnectionIndex("right", "ellipse")).toBe(6);
    expect(sideToConnectionIndex("top", "diamond")).toBe(0);
    expect(sideToConnectionIndex("left", "diamond")).toBe(1);
    expect(sideToConnectionIndex("bottom", "diamond")).toBe(2);
    expect(sideToConnectionIndex("right", "diamond")).toBe(3);
  });

  it("applies exact 90deg CW local-axis flip rule for vertical-first bentConnector3", () => {
    const downRight = buildConnectorXml({
      id: 1,
      name: "Edge_DR",
      x1In: 2,
      y1In: 1,
      x2In: 4,
      y2In: 3,
      stroke: "1A1625",
      prst: "bentConnector3",
      rot: 5400000,
    });
    expect(downRight).toContain('rot="5400000"');
    expect(downRight).not.toContain('flipH="1"');
    expect(downRight).toContain('flipV="1"');

    const upLeft = buildConnectorXml({
      id: 2,
      name: "Edge_UL",
      x1In: 4,
      y1In: 3,
      x2In: 2,
      y2In: 1,
      stroke: "1A1625",
      prst: "bentConnector3",
      rot: 5400000,
    });
    expect(upLeft).toContain('flipH="1"');
    expect(upLeft).not.toContain('flipV="1"');
  });

  it("renders valid OOXML flowchart with glued connectors, nodes before edges, and zero-inset diamond", () => {
    const md = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "## فلوچارت",
      "",
      "```mermaid",
      "flowchart TD",
      '    A["شروع"] --> B{"آیا معتبر؟"}',
      '    B -->|"بله"| C("ثبت")',
      '    B -->|"خیر"| D["خطا"]',
      '    C --> E(("پایان"))',
      "    D --> E",
      "```",
    ].join("\n");

    const deck = applyBidiToDeck(parseDeck(md, { file: "fc.md" }));
    const ir = layoutDeck(deck, { theme: LIGHT_THEME });
    const res = renderPptxWithDiagnostics(ir);
    expect(res.diagnostics).toEqual([]);
    const check = validateOoxmlBuffer(res.bytes, "fc.pptx");
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);

    const zip = unzipSync(res.bytes);
    const slide1Bytes = zip["ppt/slides/slide1.xml"];
    if (!slide1Bytes) throw new Error("Missing slide1.xml");
    const slide1 = strFromU8(slide1Bytes);
    expect(slide1).toContain("<p:cxnSp>");
    expect(slide1).toContain("<a:stCxn ");
    expect(slide1).toContain("<a:endCxn ");
    expect(slide1).toContain('prst="diamond"');
    expect(slide1).toContain('lIns="0" rIns="0" tIns="0" bIns="0"');
    expect(slide1).not.toMatch(/[\u2066-\u2069]/);
    // Nodes must appear before connectors so arrowheads stay unclipped.
    const lastNodeIdx = slide1.lastIndexOf('name="Node_');
    const firstEdgeIdx = slide1.indexOf('name="Edge_');
    expect(lastNodeIdx).toBeGreaterThan(-1);
    expect(firstEdgeIdx).toBeGreaterThan(lastNodeIdx);
  });

  it("renders sequenceDiagram with lifelines, notes, self-message loop in dark theme", () => {
    const md = [
      "## توالی",
      "",
      "::: mermaid",
      "sequenceDiagram",
      "    participant C as کلاینت",
      "    participant S as سرور",
      "    C->>S: درخواست",
      "    S->>S: بررسی",
      "    Note over C,S: کش",
      "    S-->>C: پاسخ",
      ":::",
    ].join("\n");

    const deck = applyBidiToDeck(parseDeck(md, { file: "seq.md" }));
    const ir = layoutDeck(deck, { theme: DARK_THEME });
    const res = renderPptxWithDiagnostics(ir);
    const check = validateOoxmlBuffer(res.bytes, "seq.pptx");
    expect(check.ok).toBe(true);

    const zip = unzipSync(res.bytes);
    const slide1Bytes = zip["ppt/slides/slide1.xml"];
    if (!slide1Bytes) throw new Error("Missing slide1.xml");
    const slide1 = strFromU8(slide1Bytes);
    expect(slide1).toContain('name="Lifeline_');
    expect(slide1).toContain('name="ActorTop_');
    expect(slide1).toContain('name="ActorBottom_');
    expect(slide1).toContain('name="Note_');
    expect(slide1).toContain('name="MsgSelfTop_');
    expect(slide1).toContain('name="MsgSelfBot_');
    expect(slide1).not.toMatch(/[\u2066-\u2069]/);
  });
});
