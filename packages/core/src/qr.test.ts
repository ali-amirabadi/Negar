import * as jsQrMod from "jsqr";
import { describe, expect, it } from "vitest";
import { layoutDeck, parseDeck, type ThemeTokens, validateDeckIR } from "./index.ts";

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

const ALPHANUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const ALIGN_CENTERS: Readonly<Record<number, readonly number[]>> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
};

function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function bchSyndrome15(value: number): number {
  let v = value;
  for (let i = 14; i >= 10; i -= 1) {
    if ((v >> i) & 1) {
      v ^= 0x537 << (i - 10);
    }
  }
  return v;
}

const DATA_BLOCKS_V1_V6: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  "1L": [[1, 19]],
  "1M": [[1, 16]],
  "1Q": [[1, 13]],
  "1H": [[1, 9]],
  "2L": [[1, 34]],
  "2M": [[1, 28]],
  "2Q": [[1, 22]],
  "2H": [[1, 16]],
  "3L": [[1, 55]],
  "3M": [[1, 44]],
  "3Q": [[2, 17]],
  "3H": [[2, 13]],
  "4L": [[1, 80]],
  "4M": [[2, 32]],
  "4Q": [[2, 24]],
  "4H": [[4, 9]],
  "5L": [[1, 108]],
  "5M": [[2, 43]],
  "5Q": [
    [2, 15],
    [2, 16],
  ],
  "5H": [
    [2, 11],
    [2, 12],
  ],
  "6L": [[2, 68]],
  "6M": [[4, 27]],
  "6Q": [[4, 19]],
  "6H": [[4, 15]],
};

/** Pure-TS ISO/IEC 18004 QR decoder (Versions 1-6, all ECC levels L/M/Q/H). */
function decodeQrMatrix(matrix: boolean[][]): { text: string; ecc: string; version: number } {
  const size = matrix.length;
  const version = (size - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 6) {
    throw new Error(`Unsupported QR size ${size}`);
  }
  const at = (r: number, c: number): number => (matrix[r]?.[c] ? 1 : 0);

  // Check top-left, top-right, bottom-left 7x7 finder cores.
  const verifyFinder = (r0: number, c0: number): void => {
    for (let dr = 0; dr < 7; dr += 1) {
      for (let dc = 0; dc < 7; dc += 1) {
        const edge = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const expected = edge || inner ? 1 : 0;
        if (at(r0 + dr, c0 + dc) !== expected) {
          throw new Error(`Finder mismatch at (${r0 + dr}, ${c0 + dc})`);
        }
      }
    }
  };
  verifyFinder(0, 0);
  verifyFinder(0, size - 7);
  verifyFinder(size - 7, 0);

  // Check alternating timing patterns.
  for (let i = 8; i < size - 8; i += 1) {
    const exp = i % 2 === 0 ? 1 : 0;
    if (at(6, i) !== exp || at(i, 6) !== exp) {
      throw new Error(`Timing mismatch at ${i}`);
    }
  }

  // Read primary format info (around top-left finder).
  const coords: Array<[number, number]> = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
  let rawFmt = 0;
  for (const [r, c] of coords) {
    rawFmt = (rawFmt << 1) | at(r, c);
  }
  const fmt = rawFmt ^ 0x5412;
  if (bchSyndrome15(fmt) !== 0) {
    throw new Error(`Invalid format BCH syndrome for 0x${rawFmt.toString(16)}`);
  }
  const eccBits = (fmt >> 13) & 3;
  const ecc = eccBits === 1 ? "L" : eccBits === 0 ? "M" : eccBits === 3 ? "Q" : "H";
  const maskId = (fmt >> 10) & 7;

  // Mark function modules.
  const isFunc = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const markRect = (r0: number, c0: number, h: number, w: number): void => {
    for (let r = r0; r < r0 + h; r += 1) {
      for (let c = c0; c < c0 + w; c += 1) {
        const row = isFunc[r];
        if (row && c >= 0 && c < size) row[c] = true;
      }
    }
  };
  markRect(0, 0, 9, 9);
  markRect(0, size - 8, 9, 8);
  markRect(size - 8, 0, 8, 9);
  for (let i = 0; i < size; i += 1) {
    const row6 = isFunc[6];
    if (row6) row6[i] = true;
    const rowI = isFunc[i];
    if (rowI) rowI[6] = true;
  }
  const centers = ALIGN_CENTERS[version] ?? [];
  for (const cr of centers) {
    for (const cc of centers) {
      const overlaps =
        (cr <= 8 && cc <= 8) || (cr <= 8 && cc >= size - 9) || (cr >= size - 9 && cc <= 8);
      if (!overlaps) markRect(cr - 2, cc - 2, 5, 5);
    }
  }
  if (version >= 7) {
    markRect(0, size - 11, 6, 3);
    markRect(size - 11, 0, 3, 6);
  }

  // Read unmasked bitstream in ISO zigzag order and de-interleave data codewords.
  const rawBits: number[] = [];
  let up = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = up ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const cc = c + dc;
        if (!isFunc[r]?.[cc]) {
          const bit = at(r, cc) ^ (maskBit(maskId, r, cc) ? 1 : 0);
          rawBits.push(bit);
        }
      }
    }
    up = !up;
  }

  const rawCodewords: number[] = [];
  for (let i = 0; i + 8 <= rawBits.length; i += 8) {
    let cw = 0;
    for (let b = 0; b < 8; b += 1) {
      cw = (cw << 1) | (rawBits[i + b] ?? 0);
    }
    rawCodewords.push(cw);
  }
  const blockSpec = DATA_BLOCKS_V1_V6[`${version}${ecc}`];
  if (!blockSpec) {
    throw new Error(`Missing block spec for V${version}-${ecc}`);
  }
  const blocks: number[][] = [];
  for (const [count, len] of blockSpec) {
    for (let i = 0; i < count; i += 1) {
      blocks.push(new Array<number>(len).fill(0));
    }
  }
  let cwIdx = 0;
  const maxBlockLen = Math.max(...blocks.map((b) => b.length));
  for (let col = 0; col < maxBlockLen; col += 1) {
    for (const block of blocks) {
      if (col < block.length) {
        block[col] = rawCodewords[cwIdx++] ?? 0;
      }
    }
  }
  const bits: number[] = [];
  for (const cw of blocks.flat()) {
    for (let b = 7; b >= 0; b -= 1) {
      bits.push((cw >> b) & 1);
    }
  }

  let pos = 0;
  const readBits = (n: number): number => {
    let val = 0;
    for (let i = 0; i < n; i += 1) {
      val = (val << 1) | (bits[pos++] ?? 0);
    }
    return val;
  };

  let out = "";
  const byteBytes: number[] = [];
  const decodeUtf8 = (bytes: readonly number[]): string => {
    let text = "";
    for (let i = 0; i < bytes.length; ) {
      const b0 = bytes[i] ?? 0;
      if (b0 < 0x80) {
        text += String.fromCharCode(b0);
        i += 1;
      } else if ((b0 & 0xe0) === 0xc0) {
        const b1 = bytes[i + 1] ?? 0;
        text += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
        i += 2;
      } else if ((b0 & 0xf0) === 0xe0) {
        const b1 = bytes[i + 1] ?? 0;
        const b2 = bytes[i + 2] ?? 0;
        text += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
        i += 3;
      } else {
        const b1 = bytes[i + 1] ?? 0;
        const b2 = bytes[i + 2] ?? 0;
        const b3 = bytes[i + 3] ?? 0;
        const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
        text += String.fromCodePoint(cp);
        i += 4;
      }
    }
    return text;
  };
  const flushBytes = (): void => {
    if (byteBytes.length > 0) {
      out += decodeUtf8(byteBytes);
      byteBytes.length = 0;
    }
  };
  while (pos + 4 <= bits.length) {
    const mode = readBits(4);
    if (mode === 0) break;
    if (mode === 7) {
      // ECI mode (UTF-8 = 26).
      readBits(8);
    } else if (mode === 4) {
      const len = readBits(8);
      for (let i = 0; i < len; i += 1) byteBytes.push(readBits(8));
      flushBytes();
    } else if (mode === 2) {
      const len = readBits(9);
      let rem = len;
      while (rem >= 2) {
        const v = readBits(11);
        out += ALPHANUM[Math.floor(v / 45)] ?? "";
        out += ALPHANUM[v % 45] ?? "";
        rem -= 2;
      }
      if (rem === 1) out += ALPHANUM[readBits(6)] ?? "";
    } else if (mode === 1) {
      const len = readBits(10);
      let rem = len;
      while (rem >= 3) {
        out += String(readBits(10)).padStart(3, "0");
        rem -= 3;
      }
      if (rem === 2) out += String(readBits(7)).padStart(2, "0");
      if (rem === 1) out += String(readBits(4));
    } else {
      throw new Error(`Unsupported QR mode ${mode}`);
    }
  }
  return { text: out, ecc, version };
}

describe("::: qr directive powered by lean-qr@2.7.4", () => {
  it("encodes URL, numeric, and Persian UTF-8 payloads that decode identically via ISO/IEC 18004", () => {
    const payloads = [
      { key: "url", value: "https://github.com/ali-amirabadi/Negar", ecc: "M" },
      { key: "text", value: "1234567890", ecc: "L" },
      { key: "text", value: "HTTPS://EXAMPLE.ORG/CS", ecc: "Q" },
      { key: "text", value: "درس مهندسی کامپیوتر - نگار", ecc: "H" },
    ];
    for (const p of payloads) {
      const md = [
        "## QR",
        "",
        "::: qr",
        `${p.key}: ${p.value}`,
        "label: اسکن کنید",
        `ecc: ${p.ecc}`,
        ":::",
      ].join("\n");
      const parsed = parseDeck(md, { file: "qr.md" });
      expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      const qr = parsed.slides[0]?.elements.find((e) => e.kind === "qr");
      expect(qr?.kind).toBe("qr");
      if (qr?.kind !== "qr") continue;

      const matrix = qr.rows.map((row) => [...row].map((ch) => ch === "1"));
      const decoded = decodeQrMatrix(matrix);
      expect(decoded.text).toBe(p.value);
      expect(qr.errorCorrection).toBe(p.ecc);

      const ir = layoutDeck(parsed, { theme: LIGHT_THEME });
      expect(validateDeckIR(ir).ok).toBe(true);
    }
  });

  it("decodes short, Persian UTF-8, and long (>V6) URL payloads via independent jsQR decoder", () => {
    const rasterizeWithQuietZone = (rows: readonly string[], size: number, scale = 4, pad = 4) => {
      const dim = (size + pad * 2) * scale;
      const rgba = new Uint8ClampedArray(dim * dim * 4);
      rgba.fill(255);
      for (let y = 0; y < size; y += 1) {
        const row = rows[y] ?? "";
        for (let x = 0; x < size; x += 1) {
          if (row[x] !== "1") continue;
          for (let dy = 0; dy < scale; dy += 1) {
            const py = (y + pad) * scale + dy;
            for (let dx = 0; dx < scale; dx += 1) {
              const px = (x + pad) * scale + dx;
              const off = (py * dim + px) * 4;
              rgba[off] = 0;
              rgba[off + 1] = 0;
              rgba[off + 2] = 0;
              rgba[off + 3] = 255;
            }
          }
        }
      }
      return { rgba, dim };
    };

    const longUrl =
      "https://github.com/ali-amirabadi/Negar/blob/develop/examples/ce-stage2-complete-sample.md?lecture=computer-architecture&topic=memory-hierarchy&semester=1405";
    const cases = [
      { key: "url", value: "https://github.com/ali-amirabadi/Negar", ecc: "M" },
      { key: "text", value: "1234567890", ecc: "L" },
      { key: "text", value: "HTTPS://EXAMPLE.ORG/CS", ecc: "Q" },
      { key: "text", value: "درس مهندسی کامپیوتر - نگار", ecc: "H" },
      { key: "url", value: longUrl, ecc: "M" },
    ];
    for (const c of cases) {
      const md = ["## QR", "", "::: qr", `${c.key}: ${c.value}`, `ecc: ${c.ecc}`, ":::"].join("\n");
      const parsed = parseDeck(md, { file: "qr-jsqr.md" });
      expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      const qr = parsed.slides[0]?.elements.find((e) => e.kind === "qr");
      expect(qr?.kind).toBe("qr");
      if (qr?.kind !== "qr") continue;

      const { rgba, dim } = rasterizeWithQuietZone(qr.rows, qr.size);
      type JsQrResult = { data: string; version: number } | null;
      type JsQrCall = (
        data: Uint8ClampedArray,
        width: number,
        height: number,
        opts?: { inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst" },
      ) => JsQrResult;
      const raw: unknown = jsQrMod;
      const decodeFn =
        typeof raw === "function" ? (raw as JsQrCall) : (raw as { default?: JsQrCall }).default;
      if (!decodeFn) throw new Error("jsQR export unavailable");
      const decoded = decodeFn(rgba, dim, dim, { inversionAttempts: "dontInvert" });
      expect(decoded).not.toBeNull();
      expect(decoded?.data).toBe(c.value);
      if (c.value === longUrl) {
        expect(qr.size).toBeGreaterThan(41);
        expect(decoded?.version).toBeGreaterThan(6);
      }
    }
  });

  it("blocks unsafe URL schemes and validates missing/invalid options", () => {
    const md = [
      "## بد",
      "",
      "::: qr",
      "url: javascript:alert(1)",
      ":::",
      "",
      "---",
      "",
      "::: qr",
      "badline",
      "ecc: Z",
      "extra: ignored",
      ":::",
      "",
      "---",
      "",
      "::: qr",
      "url: https://example.com",
      "text: fallback",
      ":::",
    ].join("\n");

    const parsed = parseDeck(md, { file: "bad-qr.md" });
    const errs = parsed.diagnostics.filter((d) => d.code === "NEG-QR-001");
    const warns = parsed.diagnostics.filter((d) => d.code === "NEG-QR-002");
    expect(errs.length).toBeGreaterThanOrEqual(4);
    expect(errs[0]?.message).toContain("Blocked unsafe QR URL");
    expect(warns.length).toBe(2);
    expect(parsed.slides[2]?.elements.some((e) => e.kind === "qr")).toBe(true);
  });
});
