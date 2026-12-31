import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { renderPptxWithDiagnostics, validateOoxmlBuffer } from "./index.ts";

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

function parseCustGeomToQrRows(slideXml: string): string[] {
  const pathRe =
    /<a:path w="(\d+)" h="(\d+)"><a:moveTo><a:pt x="(\d+)" y="(\d+)"\/><\/a:moveTo><a:lnTo><a:pt x="(\d+)" y="\d+"\/><\/a:lnTo>/g;
  let total = 0;
  const rects: Array<{ x1: number; x2: number; y: number }> = [];
  for (const m of slideXml.matchAll(pathRe)) {
    total = Number(m[1]);
    rects.push({ x1: Number(m[3]), x2: Number(m[5]), y: Number(m[4]) });
  }
  const size = total - 8;
  const grid = Array.from({ length: size }, () => Array<string>(size).fill("0"));
  for (const r of rects) {
    const row = grid[r.y - 4];
    if (!row) continue;
    for (let x = r.x1; x < r.x2; x += 1) {
      row[x - 4] = "1";
    }
  }
  return grid.map((r) => r.join(""));
}

describe("PPTX QR code rendering", () => {
  it("emits valid OOXML with white quiet-zone card, exact round-tripped <a:custGeom> modules, and dark-theme contrast", () => {
    const md = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "## لینک مخزن",
      "",
      "::: qr",
      "url: https://github.com/ali-amirabadi/Negar",
      "label: اسکن برای دریافت اسلاید",
      "ecc: M",
      ":::",
    ].join("\n");

    const deck = applyBidiToDeck(parseDeck(md, { file: "qr.md" }));
    const qrEl = deck.slides[0]?.elements.find((e) => e.kind === "qr");
    expect(qrEl?.kind).toBe("qr");
    if (qrEl?.kind !== "qr") return;

    const ir = layoutDeck(deck, { theme: DARK_THEME });
    const res = renderPptxWithDiagnostics(ir);
    expect(res.diagnostics).toEqual([]);
    const check = validateOoxmlBuffer(res.bytes, "qr.pptx");
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);

    const zip = unzipSync(res.bytes);
    const slide1Bytes = zip["ppt/slides/slide1.xml"];
    if (!slide1Bytes) throw new Error("Missing slide1.xml");
    const slide1 = strFromU8(slide1Bytes);

    // Must keep crisp black-on-white quiet zone even in dark mode.
    expect(slide1).toContain('name="QrQuietZone_');
    expect(slide1).toContain('<a:srgbClr val="FFFFFF"/>');
    expect(slide1).toContain('name="QrModules_');
    expect(slide1).toContain('<a:srgbClr val="000000"/>');
    expect(slide1).toContain('name="QrCaption_');
    expect(slide1).not.toMatch(/[\u2066-\u2069]/);

    // Vector modules emitted in OOXML match source QR matrix bit-for-bit.
    expect(parseCustGeomToQrRows(slide1)).toEqual(qrEl.rows);
  });
});
