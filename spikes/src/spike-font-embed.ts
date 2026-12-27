import type { EmbeddedFontInput } from "./spike-direct-ooxml.ts";

function readTagOffsets(ttf: Uint8Array): Map<string, { offset: number; length: number }> {
  const view = new DataView(ttf.buffer, ttf.byteOffset, ttf.byteLength);
  const numTables = view.getUint16(4, false);
  const map = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i++) {
    const base = 12 + i * 16;
    const tag = String.fromCharCode(
      ttf[base] ?? 0,
      ttf[base + 1] ?? 0,
      ttf[base + 2] ?? 0,
      ttf[base + 3] ?? 0,
    );
    map.set(tag, {
      offset: view.getUint32(base + 8, false),
      length: view.getUint32(base + 12, false),
    });
  }
  return map;
}

function readNameString(ttf: Uint8Array, nameTable: { offset: number; length: number }, nameId: number): string {
  const view = new DataView(ttf.buffer, ttf.byteOffset, ttf.byteLength);
  const count = view.getUint16(nameTable.offset + 2, false);
  const stringOffset = view.getUint16(nameTable.offset + 4, false);
  for (let i = 0; i < count; i++) {
    const rec = nameTable.offset + 6 + i * 12;
    const platformId = view.getUint16(rec, false);
    const encodingId = view.getUint16(rec + 2, false);
    const id = view.getUint16(rec + 6, false);
    const length = view.getUint16(rec + 8, false);
    const offset = view.getUint16(rec + 10, false);
    if (id === nameId && platformId === 3 && encodingId === 1) {
      const start = nameTable.offset + stringOffset + offset;
      const bytes = ttf.subarray(start, start + length);
      let out = "";
      for (let j = 0; j < bytes.length; j += 2) {
        const hi = bytes[j] ?? 0;
        const lo = bytes[j + 1] ?? 0;
        out += String.fromCharCode((hi << 8) | lo);
      }
      return out;
    }
  }
  return "";
}

function encodeUtf16Le(str: string): Uint8Array {
  const out = new Uint8Array(str.length * 2);
  const view = new DataView(out.buffer);
  for (let i = 0; i < str.length; i++) {
    view.setUint16(i * 2, str.charCodeAt(i), true);
  }
  return out;
}

/**
 * Wrap a raw TTF font in an uncompressed W3C EOT v0x00020002 container (.fntdata).
 * Flags = 0 keeps the full TrueType tables (including Arabic GSUB/GPOS shaping tables) untouched.
 */
export function wrapTtfInEot(ttf: Uint8Array): Uint8Array {
  const tables = readTagOffsets(ttf);
  const os2 = tables.get("OS/2");
  const head = tables.get("head");
  const nameTable = tables.get("name");
  if (!os2 || !head || !nameTable) {
    throw new Error("TTF missing required OS/2, head, or name table");
  }

  const view = new DataView(ttf.buffer, ttf.byteOffset, ttf.byteLength);
  const fsType = view.getUint16(os2.offset + 8, false);
  if (fsType !== 0) {
    throw new Error(`Refusing to embed font with non-installable fsType=${fsType}`);
  }

  const panose = ttf.subarray(os2.offset + 32, os2.offset + 42);
  const weight = view.getUint16(os2.offset + 4, false);
  const fsSelection = view.getUint16(os2.offset + 62, false);
  const italic = (fsSelection & 0x0001) !== 0 ? 1 : 0;
  const unicodeRanges = [
    view.getUint32(os2.offset + 42, false),
    view.getUint32(os2.offset + 46, false),
    view.getUint32(os2.offset + 50, false),
    view.getUint32(os2.offset + 54, false),
  ];
  const codePageRanges = [
    view.getUint32(os2.offset + 78, false),
    view.getUint32(os2.offset + 82, false),
  ];
  const checkSumAdjustment = view.getUint32(head.offset + 8, false);

  const familyName = encodeUtf16Le(readNameString(ttf, nameTable, 1) || "Unknown");
  const styleName = encodeUtf16Le(readNameString(ttf, nameTable, 2) || "Regular");
  const versionName = encodeUtf16Le(readNameString(ttf, nameTable, 5) || "Version 1.0");
  const fullName = encodeUtf16Le(readNameString(ttf, nameTable, 4) || "Unknown Regular");

  // EOT v0x00020002 header layout (little-endian fields; raw TTF bytes appended verbatim)
  const fixedPrefixSize =
    4 + // EOTSize
    4 + // FontDataSize
    4 + // Version
    4 + // Flags
    10 + // FontPANOSE
    1 + // Charset
    1 + // Italic
    4 + // Weight
    2 + // fsType
    2 + // MagicNumber
    16 + // UnicodeRange1..4
    8 + // CodePageRange1..2
    4 + // CheckSumAdjustment
    16; // Reserved1..4

  const stringsSize =
    2 + 2 + familyName.length +
    2 + 2 + styleName.length +
    2 + 2 + versionName.length +
    2 + 2 + fullName.length +
    2 + 2 + // Padding5 + RootStringSize (0)
    4 + // RootStringCheckSum (0)
    4 + // EUDCCodePage (0)
    2 + // Padding6 (0)
    2 + // SignatureSize (0)
    4 + // EUDCFlags (0)
    4; // EUDCFontSize (0)

  const totalSize = fixedPrefixSize + stringsSize + ttf.length;
  const out = new Uint8Array(totalSize);
  const ov = new DataView(out.buffer);
  let p = 0;
  const u8 = (v: number) => { ov.setUint8(p, v); p += 1; };
  const u16 = (v: number) => { ov.setUint16(p, v, true); p += 2; };
  const u32 = (v: number) => { ov.setUint32(p, v, true); p += 4; };
  const putBytes = (b: Uint8Array) => { out.set(b, p); p += b.length; };

  u32(totalSize);
  u32(ttf.length);
  u32(0x00020002);
  u32(0); // Flags = 0 (uncompressed, un-XORed)
  putBytes(panose);
  u8(0x01); // DEFAULT_CHARSET
  u8(italic);
  u32(weight);
  u16(fsType);
  u16(0x504c); // MagicNumber 'LP'
  for (const r of unicodeRanges) u32(r);
  for (const r of codePageRanges) u32(r);
  u32(checkSumAdjustment);
  u32(0); u32(0); u32(0); u32(0); // Reserved1..4

  u16(0); u16(familyName.length); putBytes(familyName);
  u16(0); u16(styleName.length); putBytes(styleName);
  u16(0); u16(versionName.length); putBytes(versionName);
  u16(0); u16(fullName.length); putBytes(fullName);
  u16(0); u16(0); // Padding5 + RootStringSize
  u32(0); // RootStringCheckSum
  u32(0); // EUDCCodePage
  u16(0); // Padding6
  u16(0); // SignatureSize
  u32(0); // EUDCFlags
  u32(0); // EUDCFontSize

  putBytes(ttf);
  if (p !== totalSize) {
    throw new Error(`EOT header length mismatch: wrote ${p}, expected ${totalSize}`);
  }
  return out;
}

export function buildEmbeddedFontPayload(
  typeface: string,
  regularTtf: Uint8Array,
  boldTtf: Uint8Array,
): EmbeddedFontInput {
  return {
    typeface,
    regular: wrapTtfInEot(regularTtf),
    bold: wrapTtfInEot(boldTtf),
  };
}
