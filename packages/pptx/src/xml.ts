export const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export const EMU_PER_INCH = 914_400;
export const EMU_PER_POINT = 12_700;
export const PT_PER_INCH = 72;
export const DEFAULT_CODE_FONT = "Courier New";
export const DEFAULT_CODE_ADVANCE_RATIO = 0.6001;
export const DEFAULT_TAB_SIZE = 4;

const PERSIAN_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function inToEmu(inches: number): number {
  return Math.round(inches * EMU_PER_INCH);
}

export function ptToHundredths(pt: number): number {
  return Math.round(pt * 100);
}

export function ptToEmu(pt: number): number {
  return Math.round(pt * EMU_PER_POINT);
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Convert `#RRGGBB` or `#RRGGBBAA` to `{ rgb: "RRGGBB", alphaPct?: number }`. */
export function parseHexColor(hex: string): { rgb: string; alpha?: number } {
  const clean = hex.trim().replace(/^#/, "").toUpperCase();
  if (clean.length === 8) {
    const rgb = clean.slice(0, 6);
    const alphaByte = Number.parseInt(clean.slice(6, 8), 16);
    const alpha = Math.round((alphaByte / 255) * 100_000);
    return { rgb, alpha };
  }
  return { rgb: clean.slice(0, 6).padEnd(6, "0") };
}

export function solidFillXml(hex: string, opacity?: number): string {
  const { rgb, alpha } = parseHexColor(hex);
  const clampedOpacity = opacity !== undefined ? Math.max(0, Math.min(1, opacity)) : undefined;
  const effectiveAlpha =
    clampedOpacity !== undefined ? Math.round(clampedOpacity * 100_000) : alpha;
  if (effectiveAlpha !== undefined && effectiveAlpha < 100_000) {
    return `<a:solidFill><a:srgbClr val="${rgb}"><a:alpha val="${effectiveAlpha}"/></a:srgbClr></a:solidFill>`;
  }
  return `<a:solidFill><a:srgbClr val="${rgb}"/></a:solidFill>`;
}

/** Fixed timestamp so ZIP archive bytes stay strictly deterministic across builds. */
export function fixedZipDate(): Date {
  return new Date(Date.UTC(2026, 0, 1, 0, 0, 0));
}

/**
 * Expand tabs to spaces on a fixed column grid so PowerPoint's default tab-stop width
 * never disagrees with Method 3 comment-box horizontal offset math.
 */
export function expandTabsInCode(text: string, tabSize = DEFAULT_TAB_SIZE): string {
  let col = 0;
  let out = "";
  for (const ch of text) {
    if (ch === "\t") {
      const spaces = tabSize - (col % tabSize);
      out += " ".repeat(spaces);
      col += spaces;
    } else if (ch === "\n") {
      out += ch;
      col = 0;
    } else {
      out += ch;
      col += 1;
    }
  }
  return out;
}

/**
 * Compute rendered horizontal width in inches for an LTR code fragment emitted with an
 * explicit monospace code font (`Courier New`: `0.6001` for both ASCII and all 31 Persian
 * letters measured via `hmtx`). Handles tab stops on a 4-column grid.
 */
export function computeCodePartWidthIn(
  rawCodePart: string,
  fontSizePt: number,
  advanceRatio = DEFAULT_CODE_ADVANCE_RATIO,
  tabSize = DEFAULT_TAB_SIZE,
  persianAdvanceRatio = advanceRatio,
): number {
  const expanded = expandTabsInCode(rawCodePart, tabSize);
  const emIn = fontSizePt / PT_PER_INCH;
  let widthIn = 0;
  for (const ch of expanded) {
    if (PERSIAN_CHAR_RE.test(ch)) {
      widthIn += persianAdvanceRatio * emIn;
    } else {
      widthIn += advanceRatio * emIn;
    }
  }
  return widthIn;
}

/** Return true if text contains any Persian script characters. */
export function containsPersian(text: string): boolean {
  return PERSIAN_CHAR_RE.test(text);
}
