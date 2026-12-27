import { strToU8, zipSync } from "fflate";
import { COLORS, FONTS, SLIDE_HEIGHT_EMU, SLIDE_WIDTH_EMU, SLIDE_WIDTH_IN, escapeXml, fixedZipDate, inToEmu } from "./shared.ts";

const LRM = "\u200E";
const RLM = "\u200F";
const LRE = "\u202A";
const RLE = "\u202B";
const PDF = "\u202C";

interface TextSegment {
  text: string;
  lang: "fa-IR" | "en-US";
  code?: boolean;
  color?: string;
}

interface MatrixRow {
  num: string;
  label: string;
  segments: TextSegment[];
}

const SLIDE1_ROWS: MatrixRow[] = [
  {
    num: "۱",
    label: "قالب نوع",
    segments: [
      { text: "ساختار ", lang: "fa-IR" },
      { text: "std::vector<int>", lang: "en-US" },
      { text: " سریع است.", lang: "fa-IR" },
    ],
  },
  {
    num: "۲",
    label: "پیچیدگی ثابت",
    segments: [
      { text: "زمان دسترسی ", lang: "fa-IR" },
      { text: "O(1)", lang: "en-US" },
      { text: " محاسبه شد.", lang: "fa-IR" },
    ],
  },
  {
    num: "۳",
    label: "پیچیدگی لگاریتمی",
    segments: [
      { text: "مرتب‌سازی ادغامی ", lang: "fa-IR" },
      { text: "O(n log n)", lang: "en-US" },
      { text: " است.", lang: "fa-IR" },
    ],
  },
  {
    num: "۴",
    label: "پرانتز و منها",
    segments: [
      { text: "کران بالای حلقه ", lang: "fa-IR" },
      { text: "(n - 1)", lang: "en-US" },
      { text: " می‌شود.", lang: "fa-IR" },
    ],
  },
  {
    num: "۵",
    label: "مقایسه",
    segments: [
      { text: "شرط ادغام ", lang: "fa-IR" },
      { text: "a[i] <= b[j]", lang: "en-US" },
      { text: " است.", lang: "fa-IR" },
    ],
  },
  {
    num: "۶",
    label: "عدد و درصد",
    segments: [
      { text: "مقدار ۴۲٪ و ", lang: "fa-IR" },
      { text: "42%", lang: "en-US" },
      { text: " و ", lang: "fa-IR" },
      { text: "10.5%", lang: "en-US" },
      { text: " برابرند.", lang: "fa-IR" },
    ],
  },
];

const SLIDE2_ROWS: MatrixRow[] = [
  {
    num: "۷",
    label: "انگلیسی ابتدا",
    segments: [
      { text: "PowerPoint", lang: "en-US" },
      { text: " نمایشگر اصلی است.", lang: "fa-IR" },
    ],
  },
  {
    num: "۸",
    label: "انگلیسی انتها",
    segments: [
      { text: "الگوریتم اصلی: ", lang: "fa-IR" },
      { text: "Merge Sort", lang: "en-US" },
      { text: ".", lang: "fa-IR" },
    ],
  },
  {
    num: "۹",
    label: "پرانتز فارسی",
    segments: [
      { text: "مرتب‌سازی ادغامی (", lang: "fa-IR" },
      { text: "Merge Sort", lang: "en-US" },
      { text: ") سریع است.", lang: "fa-IR" },
    ],
  },
  {
    num: "۱۰",
    label: "مسیر نسبی",
    segments: [
      { text: "فایل ورودی ", lang: "fa-IR" },
      { text: "src/core/parser.ts", lang: "en-US" },
      { text: " است.", lang: "fa-IR" },
    ],
  },
  {
    num: "۱۱",
    label: "مسیر ویندوز",
    segments: [
      { text: "مسیر ", lang: "fa-IR" },
      { text: "C:\\Users\\Ali\\talk.md", lang: "en-US" },
      { text: " را باز کن.", lang: "fa-IR" },
    ],
  },
  {
    num: "۱۲",
    label: "نشانی وب",
    segments: [
      { text: "آدرس ", lang: "fa-IR" },
      { text: "https://github.com/ali-amirabadi/Negar", lang: "en-US" },
      { text: " را ببین.", lang: "fa-IR" },
    ],
  },
];

type MatrixMethod = "runs" | "runs-lrm" | "lre-pdf";

function xmlHeader(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
}

function makeRun(seg: TextSegment, sizePt: number, color: string, bold = false): string {
  const sz = Math.round(sizePt * 100);
  const b = bold ? ' b="1"' : "";
  const altLang = seg.lang === "fa-IR" ? "en-US" : "fa-IR";
  const latin = seg.code ? FONTS.code : FONTS.persian;
  const cs = FONTS.persian;
  const fill = seg.color ?? color;
  return `<a:r><a:rPr lang="${seg.lang}" altLang="${altLang}" sz="${sz}"${b} dirty="0"><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:latin typeface="${escapeXml(latin)}"/><a:ea typeface="${escapeXml(cs)}"/><a:cs typeface="${escapeXml(cs)}"/></a:rPr><a:t>${escapeXml(seg.text)}</a:t></a:r>`;
}

function rectShape(opts: {
  id: number;
  name: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  fill?: string;
  borderColor?: string;
  borderWidthPt?: number;
  paragraphsXml: string;
  anchor?: "t" | "ctr" | "b";
  lInsIn?: number;
  rInsIn?: number;
  tInsIn?: number;
  bInsIn?: number;
}): string {
  const fillXml = opts.fill ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>` : "<a:noFill/>";
  const lnXml = opts.borderColor
    ? `<a:ln w="${Math.round((opts.borderWidthPt ?? 0.75) * 12700)}"><a:solidFill><a:srgbClr val="${opts.borderColor}"/></a:solidFill></a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  const lIns = inToEmu(opts.lInsIn ?? 0.12);
  const rIns = inToEmu(opts.rInsIn ?? 0.12);
  const tIns = inToEmu(opts.tInsIn ?? 0.06);
  const bIns = inToEmu(opts.bInsIn ?? 0.06);
  return `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/><a:ext cx="${inToEmu(opts.wIn)}" cy="${inToEmu(opts.hIn)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillXml}${lnXml}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${lIns}" rIns="${rIns}" tIns="${tIns}" bIns="${bIns}" anchor="${opts.anchor ?? "ctr"}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`;
}

function slideShell(bgHex: string, shapesXml: string): string {
  return `${xmlHeader()}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapesXml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function renderMethodSegments(segments: TextSegment[], method: MatrixMethod): TextSegment[] {
  return segments.map((seg) => {
    if (seg.lang === "fa-IR" || method === "runs") return seg;
    if (method === "runs-lrm") {
      return { ...seg, text: `${LRM}${seg.text}${LRM}` };
    }
    return { ...seg, text: `${LRE}${seg.text}${PDF}` };
  });
}

function buildMatrixSlide(title: string, rows: MatrixRow[]): string {
  let id = 2;
  const shapes: string[] = [];

  shapes.push(
    rectShape({
      id: id++,
      name: "AccentBar",
      xIn: 0,
      yIn: 0,
      wIn: SLIDE_WIDTH_IN,
      hIn: 0.08,
      fill: COLORS.violet,
      paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
      lInsIn: 0,
      rInsIn: 0,
      tInsIn: 0,
      bInsIn: 0,
    }),
  );

  shapes.push(
    rectShape({
      id: id++,
      name: "Title",
      xIn: 0.35,
      yIn: 0.22,
      wIn: SLIDE_WIDTH_IN - 0.7,
      hIn: 0.58,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: title, lang: "fa-IR" }, 22, COLORS.ink, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
    }),
  );

  // Right-to-left columns: [label on far right, method 1, method 2, method 3 on left]
  const cols = [
    { key: "label" as const, xIn: 11.15, wIn: 1.85, header: "ردیف", bg: COLORS.ink },
    { key: "runs" as const, xIn: 7.55, wIn: 3.6, header: "روش ۱", bg: COLORS.violet },
    { key: "runs-lrm" as const, xIn: 3.95, wIn: 3.6, header: "روش ۲", bg: COLORS.turquoise },
    { key: "lre-pdf" as const, xIn: 0.35, wIn: 3.6, header: "روش ۳", bg: "B45309" },
  ];

  const headerY = 0.92;
  const headerH = 0.5;
  for (const col of cols) {
    shapes.push(
      rectShape({
        id: id++,
        name: `Hdr_${col.key}`,
        xIn: col.xIn,
        yIn: headerY,
        wIn: col.wIn,
        hIn: headerH,
        fill: col.bg,
        borderColor: COLORS.white,
        borderWidthPt: 0.75,
        paragraphsXml: `<a:p><a:pPr algn="ctr" rtl="1"/>${makeRun({ text: col.header, lang: "fa-IR" }, 13, COLORS.white, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
      }),
    );
  }

  const startY = 1.44;
  const rowH = 0.93;
  rows.forEach((row, rIdx) => {
    const yIn = startY + rIdx * rowH;
    const rowBg = rIdx % 2 === 0 ? COLORS.white : "F4F2FA";

    // Row number + pure Persian label
    shapes.push(
      rectShape({
        id: id++,
        name: `Row_${rIdx + 1}_Label`,
        xIn: cols[0]!.xIn,
        yIn,
        wIn: cols[0]!.wIn,
        hIn: rowH,
        fill: "EDE9FE",
        borderColor: COLORS.borderLight,
        borderWidthPt: 0.75,
        paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: `${row.num}  ${row.label}`, lang: "fa-IR" }, 12, COLORS.ink, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
      }),
    );

    for (const col of cols.slice(1)) {
      const method = col.key as MatrixMethod;
      const segs = renderMethodSegments(row.segments, method);
      const runsXml = segs.map((s) => makeRun(s, 11.5, COLORS.ink)).join("");
      shapes.push(
        rectShape({
          id: id++,
          name: `Row_${rIdx + 1}_${method}`,
          xIn: col.xIn,
          yIn,
          wIn: col.wIn,
          hIn: rowH,
          fill: rowBg,
          borderColor: COLORS.borderLight,
          borderWidthPt: 0.75,
          paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"><a:lnSpc><a:spcPct val="125000"/></a:lnSpc></a:pPr>${runsXml}<a:endParaRPr lang="fa-IR"/></a:p>`,
        }),
      );
    }
  });

  // Footer legend with pure Persian only (no English codes on slide)
  shapes.push(
    rectShape({
      id: id++,
      name: "Legend",
      xIn: 0.35,
      yIn: 7.08,
      wIn: SLIDE_WIDTH_IN - 0.7,
      hIn: 0.34,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: "روش ۱: تکه جدا با زبان     |     روش ۲: تکه جدا با نشانگر چپ در دو طرف     |     روش ۳: قالب‌بندی چپ به راست", lang: "fa-IR" }, 11, COLORS.muted)}<a:endParaRPr lang="fa-IR"/></a:p>`,
    }),
  );

  return slideShell(COLORS.paper, shapes.join(""));
}

function codeLinePara(segments: TextSegment[]): string {
  const runs = segments.map((s) => makeRun(s, 15.5, COLORS.codeText)).join("");
  return `<a:p><a:pPr algn="l" rtl="0"><a:lnSpc><a:spcPct val="140000"/></a:lnSpc></a:pPr>${runs}<a:endParaRPr lang="en-US" sz="1550"/></a:p>`;
}

function buildCodeCommentsSlide(): string {
  let id = 2;
  const shapes: string[] = [];

  shapes.push(
    rectShape({
      id: id++,
      name: "AccentBar",
      xIn: 0,
      yIn: 0,
      wIn: SLIDE_WIDTH_IN,
      hIn: 0.08,
      fill: COLORS.turquoise,
      paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
      lInsIn: 0,
      rInsIn: 0,
      tInsIn: 0,
      bInsIn: 0,
    }),
  );

  shapes.push(
    rectShape({
      id: id++,
      name: "Title",
      xIn: 0.6,
      yIn: 0.3,
      wIn: SLIDE_WIDTH_IN - 1.2,
      hIn: 0.65,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: "آزمایش سه روش برای کامنت فارسی درون کد", lang: "fa-IR" }, 23, COLORS.paper, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
    }),
  );

  const cards: Array<{ label: string; accent: string; lines: TextSegment[][] }> = [
    {
      label: "۱  نشانگر راست در انتهای کامنت",
      accent: COLORS.saffron,
      lines: [
        [
          { text: "// ", lang: "en-US", code: true, color: "8B949E" },
          { text: `پیاده‌سازی مرتب‌سازی ادغامی (Merge Sort)${RLM}`, lang: "fa-IR", code: true, color: "94A3B8" },
        ],
        [
          { text: "int ", lang: "en-US", code: true, color: "FF7B72" },
          { text: "mid = lo + (hi - lo) / ", lang: "en-US", code: true, color: COLORS.codeText },
          { text: "2", lang: "en-US", code: true, color: "79C0FF" },
          { text: "; // ", lang: "en-US", code: true, color: "8B949E" },
          { text: `محاسبه‌ی نقطه‌ی میانی${RLM}`, lang: "fa-IR", code: true, color: "94A3B8" },
        ],
        [
          { text: "merge", lang: "en-US", code: true, color: "D2A8FF" },
          { text: "(a, lo, mid, hi); // ", lang: "en-US", code: true, color: "8B949E" },
          { text: `هزینه‌ی ادغام: O(n)${RLM}`, lang: "fa-IR", code: true, color: "94A3B8" },
        ],
      ],
    },
    {
      label: "۲  قالب‌بندی راست به چپ دور متن کامنت",
      accent: COLORS.turquoise,
      lines: [
        [
          { text: "// ", lang: "en-US", code: true, color: "8B949E" },
          { text: `${RLE}پیاده‌سازی مرتب‌سازی ادغامی (Merge Sort)${PDF}`, lang: "fa-IR", code: true, color: "94A3B8" },
        ],
        [
          { text: "int ", lang: "en-US", code: true, color: "FF7B72" },
          { text: "mid = lo + (hi - lo) / ", lang: "en-US", code: true, color: COLORS.codeText },
          { text: "2", lang: "en-US", code: true, color: "79C0FF" },
          { text: "; // ", lang: "en-US", code: true, color: "8B949E" },
          { text: `${RLE}محاسبه‌ی نقطه‌ی میانی${PDF}`, lang: "fa-IR", code: true, color: "94A3B8" },
        ],
        [
          { text: "merge", lang: "en-US", code: true, color: "D2A8FF" },
          { text: "(a, lo, mid, hi); // ", lang: "en-US", code: true, color: "8B949E" },
          { text: `${RLE}هزینه‌ی ادغام: O(n)${PDF}`, lang: "fa-IR", code: true, color: "94A3B8" },
        ],
      ],
    },
    {
      label: "۳  تکه جدا برای هر زبان بدون نشانگر پنهان",
      accent: COLORS.violet,
      lines: [
        [
          { text: "// ", lang: "en-US", code: true, color: "8B949E" },
          { text: "پیاده‌سازی مرتب‌سازی ادغامی (", lang: "fa-IR", code: true, color: "94A3B8" },
          { text: "Merge Sort", lang: "en-US", code: true, color: "94A3B8" },
          { text: ")", lang: "fa-IR", code: true, color: "94A3B8" },
        ],
        [
          { text: "int ", lang: "en-US", code: true, color: "FF7B72" },
          { text: "mid = lo + (hi - lo) / ", lang: "en-US", code: true, color: COLORS.codeText },
          { text: "2", lang: "en-US", code: true, color: "79C0FF" },
          { text: "; // ", lang: "en-US", code: true, color: "8B949E" },
          { text: "محاسبه‌ی نقطه‌ی میانی", lang: "fa-IR", code: true, color: "94A3B8" },
        ],
        [
          { text: "merge", lang: "en-US", code: true, color: "D2A8FF" },
          { text: "(a, lo, mid, hi); // ", lang: "en-US", code: true, color: "8B949E" },
          { text: "هزینه‌ی ادغام: ", lang: "fa-IR", code: true, color: "94A3B8" },
          { text: "O(n)", lang: "en-US", code: true, color: "94A3B8" },
        ],
      ],
    },
  ];

  cards.forEach((card, idx) => {
    const yBase = 1.1 + idx * 2.02;
    shapes.push(
      rectShape({
        id: id++,
        name: `CommentLabel_${idx + 1}`,
        xIn: 0.6,
        yIn: yBase,
        wIn: SLIDE_WIDTH_IN - 1.2,
        hIn: 0.36,
        paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: card.label, lang: "fa-IR" }, 13, card.accent, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
      }),
    );
    shapes.push(
      rectShape({
        id: id++,
        name: `CommentCard_${idx + 1}`,
        xIn: 0.6,
        yIn: yBase + 0.38,
        wIn: SLIDE_WIDTH_IN - 1.2,
        hIn: 1.48,
        fill: COLORS.ink,
        borderColor: card.accent,
        borderWidthPt: 1.25,
        lInsIn: 0.35,
        rInsIn: 0.35,
        tInsIn: 0.14,
        bInsIn: 0.14,
        paragraphsXml: card.lines.map(codeLinePara).join(""),
      }),
    );
  });

  return slideShell(COLORS.night, shapes.join(""));
}

function assertNoIsolates(xml: string, partName: string): void {
  if (/[\u2066-\u2069]/.test(xml)) {
    throw new Error(`Forbidden Unicode directional isolate (U+2066..U+2069) found in ${partName}`);
  }
}

export function buildBidiMatrixPptx(): Uint8Array {
  const slide1 = buildMatrixSlide("جدول آزمایش دوجهته — بخش اول", SLIDE1_ROWS);
  const slide2 = buildMatrixSlide("جدول آزمایش دوجهته — بخش دوم", SLIDE2_ROWS);
  const slide3 = buildCodeCommentsSlide();

  assertNoIsolates(slide1, "slide1.xml");
  assertNoIsolates(slide2, "slide2.xml");
  assertNoIsolates(slide3, "slide3.xml");

  const files: Record<string, Uint8Array> = {};
  const addXml = (path: string, xml: string) => {
    files[path] = strToU8(xml);
  };

  addXml(
    "[Content_Types].xml",
    `${xmlHeader()}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`,
  );
  addXml(
    "_rels/.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
  );
  addXml(
    "ppt/presentation.xml",
    `${xmlHeader()}<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" rtl="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst><p:sldSz cx="${SLIDE_WIDTH_EMU}" cy="${SLIDE_HEIGHT_EMU}"/><p:notesSz cx="${SLIDE_HEIGHT_EMU}" cy="${SLIDE_WIDTH_EMU}"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="fa-IR"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
  );
  addXml(
    "ppt/_rels/presentation.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/><Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/><Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/></Relationships>`,
  );
  addXml(
    "ppt/presProps.xml",
    `${xmlHeader()}<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`,
  );
  addXml(
    "ppt/viewProps.xml",
    `${xmlHeader()}<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:cSldViewPr></p:slideViewPr></p:viewPr>`,
  );
  addXml(
    "ppt/tableStyles.xml",
    `${xmlHeader()}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`,
  );
  addXml(
    "ppt/theme/theme1.xml",
    `${xmlHeader()}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Negar"><a:themeElements><a:clrScheme name="Negar"><a:dk1><a:srgbClr val="${COLORS.ink}"/></a:dk1><a:lt1><a:srgbClr val="${COLORS.paper}"/></a:lt1><a:dk2><a:srgbClr val="${COLORS.night}"/></a:dk2><a:lt2><a:srgbClr val="${COLORS.white}"/></a:lt2><a:accent1><a:srgbClr val="${COLORS.violet}"/></a:accent1><a:accent2><a:srgbClr val="${COLORS.turquoise}"/></a:accent2><a:accent3><a:srgbClr val="${COLORS.saffron}"/></a:accent3><a:accent4><a:srgbClr val="${COLORS.violet}"/></a:accent4><a:accent5><a:srgbClr val="${COLORS.turquoise}"/></a:accent5><a:accent6><a:srgbClr val="${COLORS.saffron}"/></a:accent6><a:hlink><a:srgbClr val="${COLORS.violet}"/></a:hlink><a:folHlink><a:srgbClr val="${COLORS.turquoise}"/></a:folHlink></a:clrScheme><a:fontScheme name="Negar"><a:majorFont><a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/></a:majorFont><a:minorFont><a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/></a:minorFont></a:fontScheme><a:fmtScheme name="Negar"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/></a:theme>`,
  );
  addXml(
    "ppt/slideMasters/slideMaster1.xml",
    `${xmlHeader()}<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  addXml(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`,
  );
  addXml(
    "ppt/slideLayouts/slideLayout1.xml",
    `${xmlHeader()}<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  );
  addXml(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
  );
  addXml("ppt/slides/slide1.xml", slide1);
  addXml("ppt/slides/slide2.xml", slide2);
  addXml("ppt/slides/slide3.xml", slide3);
  for (const n of [1, 2, 3]) {
    addXml(
      `ppt/slides/_rels/slide${n}.xml.rels`,
      `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
    );
  }

  const ordered: Record<string, Uint8Array> = {};
  for (const k of Object.keys(files).sort()) {
    const val = files[k];
    if (val) ordered[k] = val;
  }
  return zipSync(ordered, { level: 6, mtime: fixedZipDate() });
}
