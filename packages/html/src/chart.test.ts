import type { ChartElement, DeckIR } from "@negar/core";
import { describe, expect, it } from "vitest";
import { renderHtml } from "./index.ts";

const THEME: DeckIR["theme"] = {
  id: "negar-light",
  name: "Negar Light",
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

function deckWithChart(el: ChartElement, dir: "rtl" | "ltr"): DeckIR {
  return {
    irVersion: "1",
    metadata: {
      title: "Charts",
      lang: dir === "rtl" ? "fa" : "en",
      dir,
      digits: dir === "rtl" ? "persian" : "latin",
      theme: "negar-light",
      aspectRatio: "16:9",
    },
    theme: THEME,
    fonts: [],
    assets: [],
    diagnostics: [],
    slides: [
      {
        id: "s1",
        index: 0,
        layout: "content",
        dir,
        animations: [],
        location: { line: 1, column: 1, file: "deck.md" },
        boxes: [{ id: "b1", rect: { x: 0.7, y: 1.3, w: 11.9, h: 4.5 }, zIndex: 1, element: el }],
      },
    ],
  };
}

describe("renderHtml inline SVG charts", () => {
  it("renders bar (multi-series, negative, 1k+ ticks), line, and pie (full & multi-slice) safely", () => {
    const loc = { line: 1, column: 1, file: "deck.md" };
    const barHtml = renderHtml(
      deckWithChart(
        {
          id: "c1",
          kind: "chart",
          chartType: "bar",
          title: "نمودار <تست>",
          categories: ["الف", "ب", "پ"],
          series: [
            { name: "سری ۱", values: [1500, -250, 0] },
            { name: "سری ۲", values: [800, 1200, 400] },
          ],
          dir: "rtl",
          location: loc,
        },
        "rtl",
      ),
    );
    expect(barHtml).toContain("نمودار &lt;تست&gt;");
    expect(barHtml).not.toContain("نمودار <تست>");
    expect(barHtml).toContain("2k");
    expect(barHtml).toContain("<rect ");

    const lineHtml = renderHtml(
      deckWithChart(
        {
          id: "c2",
          kind: "chart",
          chartType: "line",
          categories: ["Q1", "Q2", "Q3"],
          series: [{ name: "Latency", values: [10, 22, 15] }],
          dir: "ltr",
          location: loc,
        },
        "ltr",
      ),
    );
    expect(lineHtml).toContain("<path ");
    expect(lineHtml).toContain("<circle ");

    const pieMulti = renderHtml(
      deckWithChart(
        {
          id: "c3",
          kind: "chart",
          chartType: "pie",
          title: "سهم",
          categories: ["A", "B", "Tiny"],
          series: [{ name: "Share", values: [70, 28, 2] }],
          dir: "rtl",
          location: loc,
        },
        "rtl",
      ),
    );
    expect(pieMulti).toContain("70%");
    expect(pieMulti).toContain("<path ");

    const pieFull = renderHtml(
      deckWithChart(
        {
          id: "c4",
          kind: "chart",
          chartType: "pie",
          categories: ["Only"],
          series: [{ name: "Share", values: [100] }],
          dir: "ltr",
          location: loc,
        },
        "ltr",
      ),
    );
    expect(pieFull).toContain("<circle ");
    expect(pieFull).toContain("100%");
  });
});
