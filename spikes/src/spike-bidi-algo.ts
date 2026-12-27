import { strToU8, zipSync } from "fflate";
import { segmentBidiRuns, type LangRun } from "./bidi-segment.ts";
import {
  COLORS,
  FONTS,
  SLIDE_HEIGHT_EMU,
  SLIDE_WIDTH_EMU,
  SLIDE_WIDTH_IN,
  escapeXml,
  fixedZipDate,
  inToEmu,
} from "./shared.ts";

const LRE = "\u202A";
const RLE = "\u202B";
const PDF = "\u202C";

// Exact monospace advance ratio measured from assets/fonts/jetbrains-mono/JetBrainsMono-Regular.ttf (600/1000).
const JBM_ADVANCE_RATIO = 0.6;

export const REFERENCE_SENTENCES: string[] = [
  "ساختار std::vector<int> سریع است.",
  "زمان دسترسی O(1) محاسبه شد.",
  "مرتب‌سازی ادغامی O(n log n) است.",
  "کران بالای حلقه (n - 1) می‌شود.",
  "شرط ادغام a[i] <= b[j] است.",
  "مقدار ۴۲٪ و 42% و 10.5% برابرند.",
  "PowerPoint نمایشگر اصلی است.",
  "الگوریتم اصلی: Merge Sort.",
  "مرتب‌سازی ادغامی (Merge Sort) سریع است.",
  "فایل ورودی src/core/parser.ts است.",
  "مسیر C:\\Users\\Ali\\talk.md را باز کن.",
  "آدرس https://github.com/ali-amirabadi/Negar را ببین.",
];

export const UNSEEN_SENTENCES: string[] = [
  "تابع sort(a, 0, n - 1) در زبان C++ تعریف می‌شود.",
  "اگر x >= 10 && y != 0 باشد، مقدار (x + y) / 2 چاپ می‌شود.",
  "در الگوریتم (جست‌وجوی دودویی یا Binary Search) پیچیدگی O(log n) است.",
  "مقادیر ۱۰۰٪، 99.9% و 1,024 بایت را مقایسه کن.",
  "HTTP/2 در نسخه‌ی v1.0.3 سریع‌تر از HTTP/1.1 است.",
  'نتیجه‌ی دستور git commit -m "fix(core): init" را ببین.',
  "مقدار 2026-12-27 و ساعت 14:30 ثبت شد.",
  "در پایان ارائه (اسلاید ۱۵ از ۲۰): https://negar.dev/docs?v=1&lang=fa را ببین.",
  "آرایه‌ی int[] arr = {1, 2, 3}; را بررسی کن (مقدار arr[0] برابر 1 است).",
  "نسخه‌ی 2.0 (beta) در سال ۱۴۰۵ منتشر می‌شود؟",
];

interface CodeCommentLine {
  codeTokens: Array<{ text: string; color: string }>;
  commentPrefix: string; // e.g. "// "
  commentBody: string;
}

const CODE_COMMENT_LINES: CodeCommentLine[] = [
  {
    codeTokens: [],
    commentPrefix: "// ",
    commentBody: "پیاده‌سازی مرتب‌سازی ادغامی (Merge Sort)",
  },
  {
    codeTokens: [
      { text: "int ", color: "FF7B72" },
      { text: "mid = lo + (hi - lo) / ", color: COLORS.codeText },
      { text: "2", color: "79C0FF" },
      { text: "; ", color: COLORS.codeText },
    ],
    commentPrefix: "// ",
    commentBody: "محاسبه‌ی نقطه‌ی میانی",
  },
  {
    codeTokens: [
      { text: "merge", color: "D2A8FF" },
      { text: "(a, lo, mid, hi); ", color: COLORS.codeText },
    ],
    commentPrefix: "// ",
    commentBody: "هزینه‌ی ادغام: O(n)",
  },
  {
    codeTokens: [
      { text: "if ", color: "FF7B72" },
      { text: "(lo < hi) { ", color: COLORS.codeText },
    ],
    commentPrefix: "// ",
    commentBody: "اگر lo < hi باشد، merge(a, lo, mid) با هزینه‌ی O(n log n) اجرا می‌شود.",
  },
];

const PERSIAN_DIGITS = ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹", "۱۰", "۱۱", "۱۲"];

function xmlHeader(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
}

function makeRun(
  run: LangRun,
  sizePt: number,
  color: string,
  opts?: { bold?: boolean; latinFont?: string; csFont?: string },
): string {
  const sz = Math.round(sizePt * 100);
  const b = opts?.bold ? ' b="1"' : "";
  const latin = opts?.latinFont ?? FONTS.persian;
  const cs = opts?.csFont ?? FONTS.persian;
  // Match PowerPoint native clean rPr structure (no altLang) while retaining explicit a:cs for cross-viewer safety.
  return `<a:r><a:rPr lang="${run.lang}" sz="${sz}"${b} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${escapeXml(latin)}"/><a:ea typeface="${escapeXml(cs)}"/><a:cs typeface="${escapeXml(cs)}"/></a:rPr><a:t>${escapeXml(run.text)}</a:t></a:r>`;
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
  const lIns = inToEmu(opts.lInsIn ?? 0.14);
  const rIns = inToEmu(opts.rInsIn ?? 0.14);
  const tIns = inToEmu(opts.tInsIn ?? 0.04);
  const bIns = inToEmu(opts.bInsIn ?? 0.04);
  return `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/><a:ext cx="${inToEmu(opts.wIn)}" cy="${inToEmu(opts.hIn)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillXml}${lnXml}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${lIns}" rIns="${rIns}" tIns="${tIns}" bIns="${bIns}" anchor="${opts.anchor ?? "ctr"}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`;
}

function slideShell(bgHex: string, shapesXml: string): string {
  return `${xmlHeader()}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapesXml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function buildProseSlide(title: string, subtitle: string, sentences: string[], accent: string): string {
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
      fill: accent,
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
      xIn: 0.45,
      yIn: 0.2,
      wIn: SLIDE_WIDTH_IN - 0.9,
      hIn: 0.55,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: title, lang: "fa-IR" }, 22, COLORS.ink, { bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
    }),
  );

  shapes.push(
    rectShape({
      id: id++,
      name: "Subtitle",
      xIn: 0.45,
      yIn: 0.72,
      wIn: SLIDE_WIDTH_IN - 0.9,
      hIn: 0.36,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: subtitle, lang: "fa-IR" }, 12, COLORS.muted)}<a:endParaRPr lang="fa-IR"/></a:p>`,
    }),
  );

  const count = sentences.length;
  const availH = 6.0;
  const rowH = availH / count;
  const startY = 1.15;

  sentences.forEach((sentence, idx) => {
    const yIn = startY + idx * rowH;
    const bg = idx % 2 === 0 ? COLORS.white : "F4F2FA";
    const num = PERSIAN_DIGITS[idx] ?? String(idx + 1);
    const runs = segmentBidiRuns(sentence, "fa-IR");
    const runsXml = runs.map((r) => makeRun(r, count > 10 ? 13 : 14, COLORS.ink)).join("");

    shapes.push(
      rectShape({
        id: id++,
        name: `Num_${idx + 1}`,
        xIn: 12.18,
        yIn,
        wIn: 0.7,
        hIn: rowH - 0.04,
        fill: "EDE9FE",
        borderColor: COLORS.borderLight,
        paragraphsXml: `<a:p><a:pPr algn="ctr" rtl="1"/>${makeRun({ text: num, lang: "fa-IR" }, 12, COLORS.ink, { bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
      }),
    );

    shapes.push(
      rectShape({
        id: id++,
        name: `Sentence_${idx + 1}`,
        xIn: 0.45,
        yIn,
        wIn: 11.71,
        hIn: rowH - 0.04,
        fill: bg,
        borderColor: COLORS.borderLight,
        paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${runsXml}<a:endParaRPr lang="fa-IR"/></a:p>`,
      }),
    );
  });

  return slideShell(COLORS.paper, shapes.join(""));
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
      xIn: 0.45,
      yIn: 0.18,
      wIn: SLIDE_WIDTH_IN - 0.9,
      hIn: 0.52,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: "آزمایش سه روش جدید برای کامنت فارسی درون کد", lang: "fa-IR" }, 21, COLORS.paper, { bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
    }),
  );

  const fontSizePt = 13.5;
  const commentColor = "CBD5E1";
  const cardX = 0.45;
  const cardW = SLIDE_WIDTH_IN - 0.9;
  const codePadX = 0.28;
  const cardH = 1.72;
  const sectionGap = 2.15;

  const methods: Array<{ label: string; accent: string; kind: "rle-runs" | "rle-lre" | "separate-box" }> = [
    { label: "۱  قالب‌بندی راست به چپ با تکه‌های جدا برای زبان", accent: COLORS.saffron, kind: "rle-runs" },
    { label: "۲  قالب‌بندی راست به چپ همراه با قالب‌بندی چپ برای بخش انگلیسی", accent: COLORS.violet, kind: "rle-lre" },
    { label: "۳  جعبه‌ی کامنت راست به چپ جدا کنار علامت کامنت بدون نشانگر پنهان", accent: COLORS.turquoise, kind: "separate-box" },
  ];

  methods.forEach((method, mIdx) => {
    const yBase = 0.82 + mIdx * sectionGap;
    shapes.push(
      rectShape({
        id: id++,
        name: `MethodLabel_${mIdx + 1}`,
        xIn: cardX,
        yIn: yBase,
        wIn: cardW,
        hIn: 0.32,
        paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${makeRun({ text: method.label, lang: "fa-IR" }, 12.5, method.accent, { bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
      }),
    );

    if (method.kind !== "separate-box") {
      const paras = CODE_COMMENT_LINES.map((line) => {
        const codeXml = line.codeTokens
          .map((t) => makeRun({ text: t.text, lang: "en-US" }, fontSizePt, t.color, { latinFont: FONTS.code, csFont: FONTS.persian }))
          .join("");
        const prefixXml = makeRun({ text: line.commentPrefix, lang: "en-US" }, fontSizePt, "8B949E", {
          latinFont: FONTS.code,
          csFont: FONTS.persian,
        });
        const segs = segmentBidiRuns(line.commentBody, "fa-IR");
        const rleOpen = makeRun({ text: RLE, lang: "fa-IR" }, fontSizePt, commentColor, {
          latinFont: FONTS.code,
          csFont: FONTS.persian,
        });
        const rleClose = makeRun({ text: PDF, lang: "fa-IR" }, fontSizePt, commentColor, {
          latinFont: FONTS.code,
          csFont: FONTS.persian,
        });
        const bodyXml = segs
          .map((s) => {
            const text = method.kind === "rle-lre" && s.lang === "en-US" ? `${LRE}${s.text}${PDF}` : s.text;
            return makeRun({ text, lang: s.lang }, fontSizePt, commentColor, {
              latinFont: FONTS.code,
              csFont: FONTS.persian,
            });
          })
          .join("");
        return `<a:p><a:pPr algn="l" rtl="0"><a:lnSpc><a:spcPct val="135000"/></a:lnSpc></a:pPr>${codeXml}${prefixXml}${rleOpen}${bodyXml}${rleClose}<a:endParaRPr lang="en-US" sz="${Math.round(fontSizePt * 100)}"/></a:p>`;
      }).join("");

      shapes.push(
        rectShape({
          id: id++,
          name: `MethodCard_${mIdx + 1}`,
          xIn: cardX,
          yIn: yBase + 0.34,
          wIn: cardW,
          hIn: cardH,
          fill: COLORS.ink,
          borderColor: method.accent,
          borderWidthPt: 1.25,
          lInsIn: codePadX,
          rInsIn: codePadX,
          tInsIn: 0.1,
          bInsIn: 0.1,
          paragraphsXml: paras,
        }),
      );
    } else {
      // Background card first
      shapes.push(
        rectShape({
          id: id++,
          name: "MethodCard_3_Bg",
          xIn: cardX,
          yIn: yBase + 0.34,
          wIn: cardW,
          hIn: cardH,
          fill: COLORS.ink,
          borderColor: method.accent,
          borderWidthPt: 1.25,
          lInsIn: 0,
          rInsIn: 0,
          tInsIn: 0,
          bInsIn: 0,
          paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
        }),
      );

      const lineH = 0.38;
      const topY = yBase + 0.44;
      const charWIn = (fontSizePt / 72) * JBM_ADVANCE_RATIO;

      CODE_COMMENT_LINES.forEach((line, lIdx) => {
        const yIn = topY + lIdx * lineH;
        const prefixText = line.codeTokens.map((t) => t.text).join("") + line.commentPrefix;
        const prefixWidthIn = prefixText.length * charWIn + 0.08;

        const codeXml = line.codeTokens
          .map((t) => makeRun({ text: t.text, lang: "en-US" }, fontSizePt, t.color, { latinFont: FONTS.code, csFont: FONTS.persian }))
          .join("");
        const slashXml = makeRun({ text: line.commentPrefix, lang: "en-US" }, fontSizePt, "8B949E", {
          latinFont: FONTS.code,
          csFont: FONTS.persian,
        });

        shapes.push(
          rectShape({
            id: id++,
            name: `CodePart_${lIdx + 1}`,
            xIn: cardX + codePadX,
            yIn,
            wIn: prefixWidthIn,
            hIn: lineH,
            lInsIn: 0,
            rInsIn: 0,
            tInsIn: 0,
            bInsIn: 0,
            paragraphsXml: `<a:p><a:pPr algn="l" rtl="0"/>${codeXml}${slashXml}<a:endParaRPr lang="en-US" sz="${Math.round(fontSizePt * 100)}"/></a:p>`,
          }),
        );

        const commentX = cardX + codePadX + prefixWidthIn;
        const commentW = cardX + cardW - codePadX - commentX;
        const runs = segmentBidiRuns(line.commentBody, "fa-IR");
        const runsXml = runs
          .map((r) => makeRun(r, fontSizePt, commentColor, { latinFont: FONTS.persian, csFont: FONTS.persian }))
          .join("");

        shapes.push(
          rectShape({
            id: id++,
            name: `CommentBox_${lIdx + 1}`,
            xIn: commentX,
            yIn,
            wIn: commentW,
            hIn: lineH,
            lInsIn: 0,
            rInsIn: 0,
            tInsIn: 0,
            bInsIn: 0,
            paragraphsXml: `<a:p><a:pPr algn="l" rtl="1"/>${runsXml}<a:endParaRPr lang="fa-IR" sz="${Math.round(fontSizePt * 100)}"/></a:p>`,
          }),
        );
      });
    }
  });

  return slideShell(COLORS.night, shapes.join(""));
}

function assertCleanControls(xml: string, partName: string, allowEmbed: boolean): void {
  if (/[\u2066-\u2069]/.test(xml)) {
    throw new Error(`Forbidden isolate (U+2066..U+2069) found in ${partName}`);
  }
  if (!allowEmbed && /[\u200E\u200F\u202A-\u202E]/.test(xml)) {
    throw new Error(`Unexpected hidden BiDi control char found in ${partName}`);
  }
}

export function buildBidiAlgoPptx(): Uint8Array {
  const slide1 = buildProseSlide(
    "آزمایش الگوریتم عمومی — جمله‌های مرجع",
    "بدون هیچ کاراکتر پنهان جهت؛ ساختار دقیقاً مشابه خروجی بومی خود PowerPoint",
    REFERENCE_SENTENCES,
    COLORS.violet,
  );
  const slide2 = buildProseSlide(
    "آزمایش الگوریتم عمومی — جمله‌های جدید",
    "موارد جدید که در فایل مرجع نبودند؛ بررسی عمومی بودن قاعده بدون هیچ استثنای دستی",
    UNSEEN_SENTENCES,
    COLORS.turquoise,
  );
  const slide3 = buildCodeCommentsSlide();

  assertCleanControls(slide1, "slide1.xml", false);
  assertCleanControls(slide2, "slide2.xml", false);
  assertCleanControls(slide3, "slide3.xml", true);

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
