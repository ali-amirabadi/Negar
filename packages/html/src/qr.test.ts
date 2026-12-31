import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { describe, expect, it } from "vitest";
import { renderHtml } from "./index.ts";

const DARK_THEME: ThemeTokens = {
  id: "test-dark",
  name: "Test Dark",
  mode: "dark",
  rtlMirror: true,
  slideSize: { widthIn: 13.333, heightIn: 7.5 },
  colors: {
    background: "#0F0E1A",
    surface: "#1B1930",
    surfaceAlt: "#262340",
    ink: "#FAF7F2",
    inkMuted: "#A5A0B8",
    primary: "#6D4AFF",
    secondary: "#14B8A6",
    accent: "#F5A524",
    border: "#322F4D",
    codeBackground: "#0F0E1A",
    codeBorder: "#322F4D",
    codeInk: "#F8FAFC",
    tableHeaderBg: "#1E1B4B",
    tableHeaderInk: "#FFFFFF",
    tableStripeBg: "#1E1B4B",
    error: "#EF4444",
    warning: "#F59E0B",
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
    background: "#0F0E1A",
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

function parseSvgPathToQrRows(d: string, total: number): string[] {
  const size = total - 8;
  const grid = Array.from({ length: size }, () => Array<string>(size).fill("0"));
  const re = /M(\d+) (\d+)h(\d+)v1h-\d+z/g;
  for (const m of d.matchAll(re)) {
    const x0 = Number(m[1]) - 4;
    const y0 = Number(m[2]) - 4;
    const len = Number(m[3]);
    const row = grid[y0];
    if (!row) continue;
    for (let x = x0; x < x0 + len; x += 1) {
      row[x] = "1";
    }
  }
  return grid.map((r) => r.join(""));
}

describe("HTML QR code SVG rendering", () => {
  it("renders offline crisp SVG matching IR matrix bit-for-bit with white quiet zone and escaped label", () => {
    const md = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "## اسکن کنید",
      "",
      "::: qr",
      "url: https://github.com/ali-amirabadi/Negar",
      "label: <script>x</script> مخزن",
      ":::",
    ].join("\n");

    const deck = applyBidiToDeck(parseDeck(md, { file: "qr.md" }));
    const qrEl = deck.slides[0]?.elements.find((e) => e.kind === "qr");
    expect(qrEl?.kind).toBe("qr");
    if (qrEl?.kind !== "qr") return;

    const html = renderHtml(layoutDeck(deck, { theme: DARK_THEME }));
    expect(html).toContain('class="negar-qr"');
    expect(html).toContain('shape-rendering="crispEdges"');
    expect(html).toContain('fill="#FFFFFF"');
    expect(html).toContain('fill="#000000"');
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");

    const vbMatch = /viewBox="0 0 (\d+) \d+"[\s\S]*?<path d="([^"]+)" fill="#000000"/.exec(html);
    expect(vbMatch).not.toBeNull();
    const total = Number(vbMatch?.[1] ?? 0);
    const d = vbMatch?.[2] ?? "";
    expect(parseSvgPathToQrRows(d, total)).toEqual(qrEl.rows);
  });
});
