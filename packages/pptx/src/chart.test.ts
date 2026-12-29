import { type ChartElement, type DeckIR } from "@negar/core";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { renderPptx, validateOoxmlBuffer } from "./index.ts";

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

function makeChart(id: string, chartType: ChartElement["chartType"], multi = false): ChartElement {
  return {
    id,
    kind: "chart",
    chartType,
    title: `نمودار ${chartType}`,
    categories: ["L1", "L2", "L3"],
    series: multi
      ? [
          { name: "تأخیر", values: [4, 12, 45] },
          { name: "پهنای باند", values: [100, 60, 25] },
        ]
      : [{ name: "تأخیر", values: [4, 12, 45] }],
    dir: "rtl",
    location: { line: 1, column: 1, file: "deck.md" },
  };
}

describe("renderPptx native OOXML charts", () => {
  it("emits valid chart1..3.xml parts with <c:barChart>, <c:lineChart>, and <c:pieChart>", () => {
    const deck: DeckIR = {
      irVersion: "1",
      metadata: {
        title: "Charts",
        lang: "fa",
        dir: "rtl",
        digits: "persian",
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
          dir: "rtl",
          animations: [],
          location: { line: 1, column: 1, file: "deck.md" },
          boxes: [
            {
              id: "b1",
              rect: { x: 0.8, y: 1.4, w: 11.7, h: 5.2 },
              zIndex: 1,
              element: makeChart("c1", "bar", true),
            },
          ],
        },
        {
          id: "s2",
          index: 1,
          layout: "content",
          dir: "rtl",
          animations: [],
          location: { line: 10, column: 1, file: "deck.md" },
          boxes: [
            {
              id: "b2",
              rect: { x: 0.8, y: 1.4, w: 11.7, h: 5.2 },
              zIndex: 1,
              element: makeChart("c2", "line"),
            },
          ],
        },
        {
          id: "s3",
          index: 2,
          layout: "content",
          dir: "rtl",
          animations: [],
          location: { line: 20, column: 1, file: "deck.md" },
          boxes: [
            {
              id: "b3",
              rect: { x: 0.8, y: 1.4, w: 11.7, h: 5.2 },
              zIndex: 1,
              element: makeChart("c3", "pie"),
            },
          ],
        },
      ],
    };

    const bytes = renderPptx(deck);
    const validation = validateOoxmlBuffer(bytes, "charts.pptx");
    expect(validation.ok).toBe(true);
    expect(validation.errors).toEqual([]);

    const zip = unzipSync(bytes);
    expect(strFromU8(zip["ppt/charts/chart1.xml"]!)).toContain("<c:barChart>");
    expect(strFromU8(zip["ppt/charts/chart2.xml"]!)).toContain("<c:lineChart>");
    expect(strFromU8(zip["ppt/charts/chart3.xml"]!)).toContain("<c:pieChart>");
    expect(strFromU8(zip["ppt/slides/slide1.xml"]!)).toContain("<c:chart ");
    expect(strFromU8(zip["[Content_Types].xml"]!)).toContain("/ppt/charts/chart1.xml");
  });
});
