import { describe, expect, it } from "vitest";
import {
  type IncludeResolver,
  layoutDeck,
  parseCsv,
  parseDeck,
  parseNumericCell,
  type ThemeTokens,
  validateDeckIR,
} from "./index.ts";

const TEST_THEME: ThemeTokens = {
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

function makeResolver(files: Record<string, string>, blocked: string[] = []): IncludeResolver {
  return {
    resolveCanonical(specifier: string): string | null {
      if (blocked.includes(specifier) || specifier.includes("..")) return null;
      return specifier.replace(/^\.\//, "");
    },
    readText(canonicalPath: string): string | null {
      return files[canonicalPath] ?? null;
    },
  };
}

describe("parseNumericCell", () => {
  it("parses ASCII, Persian, Arabic-Indic digits, decimals, and thousands separators", () => {
    expect(parseNumericCell("123.45")).toBe(123.45);
    expect(parseNumericCell("۱۲٬۳۴۵٫۵")).toBe(12345.5);
    expect(parseNumericCell("٤٢")).toBe(42);
    expect(parseNumericCell("−7.5")).toBe(-7.5);
    expect(parseNumericCell("1e3")).toBe(1000);
    expect(parseNumericCell(".5")).toBe(0.5);
    expect(parseNumericCell("1.2e-1")).toBe(0.12);
    expect(parseNumericCell("1e")).toBeNull();
    expect(parseNumericCell("1.2.3")).toBeNull();
    expect(parseNumericCell("")).toBeNull();
    expect(parseNumericCell("abc")).toBeNull();
  });
});

describe("parseCsv", () => {
  const loc = { line: 1, column: 1, file: "deck.md" };

  it("parses UTF-8 BOM, CRLF, quoted commas, escaped quotes, and Persian labels", () => {
    const raw = '\uFEFFlabel,score\r\n"الگوریتم ""الف""",۹۵٫۵\r\n"مرتب‌سازی, سریع",80\r\n\r\n';
    const res = parseCsv(raw, loc);
    expect(res.diagnostics).toEqual([]);
    expect(res.data?.headers).toEqual(["label", "score"]);
    expect(res.data?.rows).toEqual([
      ['الگوریتم "الف"', "۹۵٫۵"],
      ["مرتب‌سازی, سریع", "80"],
    ]);
  });

  it("reports unclosed quotes, too few rows, bad headers, and mismatched columns", () => {
    expect(parseCsv('a,b\n"unclosed', loc).diagnostics[0]?.code).toBe("NEG-CHART-001");
    expect(parseCsv("a,b\n", loc).diagnostics[0]?.code).toBe("NEG-CHART-001");
    expect(parseCsv("a\n1\n2", loc).diagnostics[0]?.code).toBe("NEG-CHART-001");
    expect(parseCsv("a,b\n1,2,3\n", loc).diagnostics[0]?.code).toBe("NEG-CHART-001");
  });
});

describe("::: chart directive", () => {
  it("parses bar, line, and pie charts into valid DeckIR", () => {
    const resolver = makeResolver({
      "bench.csv": "algo,time,mem\nQuickSort,12,4\nMergeSort,18,16\nHeapSort,25,2\n",
    });
    const md = [
      "---",
      "title: Charts Test",
      "---",
      "",
      "# Bar",
      "::: chart",
      "type: bar",
      "title: مقایسه زمان و حافظه",
      "data: ./bench.csv",
      "x: algo",
      "y: time, mem",
      ":::",
      "",
      "---",
      "",
      "# Line",
      "::: chart",
      "type: line",
      "data: ./bench.csv",
      "x: algo",
      "y: time",
      ":::",
      "",
      "---",
      "",
      "# Pie",
      "::: chart",
      "type: pie",
      "data: ./bench.csv",
      "y: time",
      ":::",
    ].join("\n");

    const parsed = parseDeck(md, { file: "deck.md", includeResolver: resolver });
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const ir = layoutDeck(parsed, { theme: TEST_THEME });
    expect(validateDeckIR(ir).ok).toBe(true);
    const bar = ir.slides[0]?.boxes.find((b) => b.element.kind === "chart")?.element;
    expect(bar?.kind).toBe("chart");
    if (bar?.kind === "chart") {
      expect(bar.chartType).toBe("bar");
      expect(bar.categories).toEqual(["QuickSort", "MergeSort", "HeapSort"]);
      expect(bar.series.map((s) => s.name)).toEqual(["time", "mem"]);
    }
  });

  it("blocks path traversal and symlink escapes with NEG-ASSET-001", () => {
    const resolver = makeResolver({}, ["link.csv"]);
    const md = [
      "::: chart",
      "data: ../secret.csv",
      ":::",
      "",
      "---",
      "",
      "::: chart",
      "data: link.csv",
      ":::",
    ].join("\n");
    const parsed = parseDeck(md, { file: "deck.md", includeResolver: resolver });
    const codes = parsed.diagnostics.map((d) => d.code);
    expect(codes.filter((c) => c === "NEG-ASSET-001")).toHaveLength(2);
  });

  it("emits NEG-CHART-001/002 diagnostics on invalid options, missing files, bad columns, and negative pie slices", () => {
    const resolver = makeResolver({
      "bad.csv": "name,val,val2\nA,-5,1\nB,oops,2\n",
      "neg.csv": "name,val,val2\nA,-5,1\nB,10,2\n",
    });
    const cases: string[] = [
      "::: chart\ntype: radar\nunknown: 1\nnoColonLine\n:::",
      "::: chart\ndata: ./missing.csv\n:::",
      "::: chart\ndata: ./bad.csv\nx: nope\n:::",
      "::: chart\ndata: ./bad.csv\nx: name\ny: nope\n:::",
      "::: chart\ndata: ./bad.csv\nx: name\ny: val\n:::",
      "::: chart\ntype: pie\ndata: ./neg.csv\nx: name\ny: val, val2\n:::",
    ];
    for (const block of cases) {
      const parsed = parseDeck(block, { file: "deck.md", includeResolver: resolver });
      expect(parsed.diagnostics.some((d) => d.code === "NEG-CHART-001")).toBe(true);
    }
    const noResolver = parseDeck("::: chart\ndata: ./a.csv\n:::", { file: "deck.md" });
    expect(noResolver.diagnostics.some((d) => d.code === "NEG-CHART-001")).toBe(true);
    const defaultY = parseDeck("::: chart\ndata: ./neg.csv\n:::", {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(defaultY.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  });
});
