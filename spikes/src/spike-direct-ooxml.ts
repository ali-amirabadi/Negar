import { strToU8, zipSync } from "fflate";
import { buildClickTimingXml, buildFadeTransitionXml } from "./ooxml-timing.ts";
import {
  COLORS,
  FONTS,
  SLIDE1_BULLETS,
  SLIDE1_PARAGRAPHS,
  SLIDE1_SUBTITLE,
  SLIDE1_TITLE,
  SLIDE2_CAPTION,
  SLIDE2_TITLE,
  SLIDE3_BOX1,
  SLIDE3_BOX2,
  SLIDE3_SUBTITLE,
  SLIDE3_TITLE,
  SLIDE_HEIGHT_EMU,
  SLIDE_WIDTH_EMU,
  SLIDE_WIDTH_IN,
  escapeXml,
  fixedZipDate,
  inToEmu,
  type StyledCodeRun,
} from "./shared.ts";

export interface EmbeddedFontInput {
  typeface: string;
  regular?: Uint8Array;
  bold?: Uint8Array;
}

export interface DirectDeckOptions {
  codeLines: StyledCodeRun[][];
  embeddedFonts?: EmbeddedFontInput[];
}

function xmlHeader(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
}

function textRun(
  text: string,
  opts: {
    sizePt: number;
    color: string;
    bold?: boolean;
    italic?: boolean;
    lang?: string;
    latinFont?: string;
    csFont?: string;
  },
): string {
  const sz = Math.round(opts.sizePt * 100);
  const b = opts.bold ? ' b="1"' : "";
  const i = opts.italic ? ' i="1"' : "";
  const lang = opts.lang ?? "fa-IR";
  const latin = opts.latinFont ?? FONTS.persian;
  const cs = opts.csFont ?? FONTS.persian;
  return `<a:r><a:rPr lang="${lang}" altLang="en-US" sz="${sz}"${b}${i} dirty="0"><a:solidFill><a:srgbClr val="${opts.color}"/></a:solidFill><a:latin typeface="${escapeXml(latin)}"/><a:ea typeface="${escapeXml(cs)}"/><a:cs typeface="${escapeXml(cs)}"/></a:rPr><a:t>${escapeXml(text)}</a:t></a:r>`;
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
  rounded?: boolean;
  paragraphsXml: string;
  anchor?: "t" | "ctr" | "b";
  lInsIn?: number;
  rInsIn?: number;
  tInsIn?: number;
  bInsIn?: number;
}): string {
  const geom = opts.rounded ? "roundRect" : "rect";
  const avLst = opts.rounded ? '<a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst>' : "<a:avLst/>";
  const fillXml = opts.fill
    ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>`
    : "<a:noFill/>";
  const lnXml = opts.borderColor
    ? `<a:ln w="${Math.round((opts.borderWidthPt ?? 1) * 12700)}"><a:solidFill><a:srgbClr val="${opts.borderColor}"/></a:solidFill></a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  const lIns = inToEmu(opts.lInsIn ?? 0.2);
  const rIns = inToEmu(opts.rInsIn ?? 0.2);
  const tIns = inToEmu(opts.tInsIn ?? 0.12);
  const bIns = inToEmu(opts.bInsIn ?? 0.12);
  const anchor = opts.anchor ?? "t";

  return `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/><a:ext cx="${inToEmu(opts.wIn)}" cy="${inToEmu(opts.hIn)}"/></a:xfrm><a:prstGeom prst="${geom}">${avLst}</a:prstGeom>${fillXml}${lnXml}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${lIns}" rIns="${rIns}" tIns="${tIns}" bIns="${bIns}" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`;
}

function slideShell(bgHex: string, shapesXml: string, extraAfterClrMap = ""): string {
  return `${xmlHeader()}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapesXml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${extraAfterClrMap}</p:sld>`;
}

function buildSlide1(): string {
  const accentBar = rectShape({
    id: 2,
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: SLIDE_WIDTH_IN,
    hIn: 0.1,
    fill: COLORS.violet,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
    lInsIn: 0,
    rInsIn: 0,
    tInsIn: 0,
    bInsIn: 0,
  });

  const titleBox = rectShape({
    id: 3,
    name: "Title",
    xIn: 0.7,
    yIn: 0.4,
    wIn: 11.933,
    hIn: 0.75,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${textRun(SLIDE1_TITLE, { sizePt: 26, color: COLORS.ink, bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const subtitleBox = rectShape({
    id: 4,
    name: "Subtitle",
    xIn: 0.7,
    yIn: 1.15,
    wIn: 11.933,
    hIn: 0.55,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${textRun(SLIDE1_SUBTITLE, { sizePt: 13, color: COLORS.muted })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const cards = SLIDE1_PARAGRAPHS.map((p, idx) => {
    const yIn = 1.85 + idx * 1.15;
    const accent = idx === 0 ? COLORS.saffron : idx === 1 ? COLORS.turquoise : COLORS.violet;
    const cardXml = `<a:p><a:pPr algn="r" rtl="1"><a:spcAft><a:spcPts val="300"/></a:spcAft></a:pPr>${textRun(p.label, { sizePt: 12, color: accent, bold: true })}<a:endParaRPr lang="fa-IR"/></a:p><a:p><a:pPr algn="r" rtl="1"><a:lnSpc><a:spcPct val="130000"/></a:lnSpc></a:pPr>${textRun(p.text, { sizePt: 15, color: COLORS.ink, latinFont: FONTS.persian, csFont: FONTS.persian })}<a:endParaRPr lang="fa-IR"/></a:p>`;
    return rectShape({
      id: 5 + idx,
      name: `BiDiCard_${p.id}`,
      xIn: 0.7,
      yIn,
      wIn: 11.933,
      hIn: 1.0,
      fill: COLORS.white,
      borderColor: accent,
      borderWidthPt: 1.5,
      rounded: true,
      anchor: "ctr",
      paragraphsXml: cardXml,
    });
  }).join("");

  const bulletsXml = SLIDE1_BULLETS.map(
    (item) =>
      `<a:p><a:pPr marR="342900" indent="-228600" algn="r" rtl="1"><a:spcAft><a:spcPts val="400"/></a:spcAft><a:buClr><a:srgbClr val="${COLORS.violet}"/></a:buClr><a:buChar char="•"/></a:pPr>${textRun(item, { sizePt: 14, color: COLORS.slate })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  ).join("");

  const bulletCard = rectShape({
    id: 8,
    name: "RtlBullets",
    xIn: 0.7,
    yIn: 5.4,
    wIn: 11.933,
    hIn: 1.6,
    fill: "F3F0FF",
    borderColor: COLORS.borderLight,
    borderWidthPt: 1,
    rounded: true,
    anchor: "ctr",
    paragraphsXml: bulletsXml,
  });

  return slideShell(COLORS.paper, accentBar + titleBox + subtitleBox + cards + bulletCard);
}

function buildSlide2(codeLines: StyledCodeRun[][]): string {
  const accentBar = rectShape({
    id: 2,
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: SLIDE_WIDTH_IN,
    hIn: 0.1,
    fill: COLORS.turquoise,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
    lInsIn: 0,
    rInsIn: 0,
    tInsIn: 0,
    bInsIn: 0,
  });

  const titleBox = rectShape({
    id: 3,
    name: "CodeSlideTitle",
    xIn: 0.7,
    yIn: 0.45,
    wIn: 11.933,
    hIn: 0.75,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${textRun(SLIDE2_TITLE, { sizePt: 25, color: COLORS.paper, bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const captionBox = rectShape({
    id: 4,
    name: "CodeSlideCaption",
    xIn: 0.7,
    yIn: 1.2,
    wIn: 11.933,
    hIn: 0.5,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${textRun(SLIDE2_CAPTION, { sizePt: 13, color: COLORS.turquoise })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const codeParagraphs = codeLines
    .map((line) => {
      if (line.length === 0) {
        return `<a:p><a:pPr algn="l" rtl="0"/><a:endParaRPr lang="en-US" sz="1700"/></a:p>`;
      }
      const runs = line
        .map((r) =>
          textRun(r.text, {
            sizePt: 17,
            color: r.color,
            bold: r.bold,
            italic: r.italic,
            lang: r.isRtl ? "fa-IR" : "en-US",
            latinFont: FONTS.code,
            csFont: FONTS.persian,
          }),
        )
        .join("");
      return `<a:p><a:pPr algn="l" rtl="0"><a:lnSpc><a:spcPct val="135000"/></a:lnSpc></a:pPr>${runs}<a:endParaRPr lang="en-US" sz="1700"/></a:p>`;
    })
    .join("");

  const codeCard = rectShape({
    id: 5,
    name: "CodeBlock",
    xIn: 0.8,
    yIn: 1.95,
    wIn: 11.733,
    hIn: 4.3,
    fill: COLORS.ink,
    borderColor: COLORS.violet,
    borderWidthPt: 1.5,
    rounded: true,
    anchor: "ctr",
    lInsIn: 0.45,
    rInsIn: 0.45,
    tInsIn: 0.35,
    bInsIn: 0.35,
    paragraphsXml: codeParagraphs,
  });

  return slideShell(COLORS.night, accentBar + titleBox + captionBox + codeCard);
}

function buildSlide3(): string {
  const accentBar = rectShape({
    id: 2,
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: SLIDE_WIDTH_IN,
    hIn: 0.1,
    fill: COLORS.saffron,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
    lInsIn: 0,
    rInsIn: 0,
    tInsIn: 0,
    bInsIn: 0,
  });

  const titleBox = rectShape({
    id: 3,
    name: "AnimTitle",
    xIn: 0.7,
    yIn: 0.5,
    wIn: 11.933,
    hIn: 0.8,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${textRun(SLIDE3_TITLE, { sizePt: 26, color: COLORS.ink, bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const subtitleBox = rectShape({
    id: 4,
    name: "AnimSubtitle",
    xIn: 0.7,
    yIn: 1.35,
    wIn: 11.933,
    hIn: 0.6,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${textRun(SLIDE3_SUBTITLE, { sizePt: 14, color: COLORS.muted })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const box1 = rectShape({
    id: 5,
    name: "AnimBox1Fade",
    xIn: 1.5,
    yIn: 2.5,
    wIn: 10.333,
    hIn: 1.3,
    fill: COLORS.violet,
    rounded: true,
    anchor: "ctr",
    paragraphsXml: `<a:p><a:pPr algn="ctr" rtl="1"/>${textRun(SLIDE3_BOX1, { sizePt: 20, color: COLORS.white, bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const box2 = rectShape({
    id: 6,
    name: "AnimBox2FlyBottom",
    xIn: 1.5,
    yIn: 4.3,
    wIn: 10.333,
    hIn: 1.3,
    fill: COLORS.turquoise,
    rounded: true,
    anchor: "ctr",
    paragraphsXml: `<a:p><a:pPr algn="ctr" rtl="1"/>${textRun(SLIDE3_BOX2, { sizePt: 20, color: COLORS.ink, bold: true })}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const transitionAndTiming =
    buildFadeTransitionXml("med") +
    buildClickTimingXml([
      { kind: "fade", spid: "5", durationMs: 500 },
      { kind: "flyBottom", spid: "6", durationMs: 600 },
    ]);

  return slideShell(COLORS.paper, accentBar + titleBox + subtitleBox + box1 + box2, transitionAndTiming);
}

function buildContentTypes(hasFonts: boolean): string {
  const fntDefault = hasFonts
    ? '<Default Extension="fntdata" ContentType="application/x-fontdata"/>'
    : "";
  return `${xmlHeader()}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${fntDefault}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`;
}

function buildTheme(): string {
  return `${xmlHeader()}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Negar"><a:themeElements><a:clrScheme name="Negar"><a:dk1><a:srgbClr val="${COLORS.ink}"/></a:dk1><a:lt1><a:srgbClr val="${COLORS.paper}"/></a:lt1><a:dk2><a:srgbClr val="${COLORS.night}"/></a:dk2><a:lt2><a:srgbClr val="${COLORS.white}"/></a:lt2><a:accent1><a:srgbClr val="${COLORS.violet}"/></a:accent1><a:accent2><a:srgbClr val="${COLORS.turquoise}"/></a:accent2><a:accent3><a:srgbClr val="${COLORS.saffron}"/></a:accent3><a:accent4><a:srgbClr val="${COLORS.violet}"/></a:accent4><a:accent5><a:srgbClr val="${COLORS.turquoise}"/></a:accent5><a:accent6><a:srgbClr val="${COLORS.saffron}"/></a:accent6><a:hlink><a:srgbClr val="${COLORS.violet}"/></a:hlink><a:folHlink><a:srgbClr val="${COLORS.turquoise}"/></a:folHlink></a:clrScheme><a:fontScheme name="Negar"><a:majorFont><a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/></a:majorFont><a:minorFont><a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/></a:minorFont></a:fontScheme><a:fmtScheme name="Negar"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/></a:theme>`;
}

export function buildDirectOoxmlPptx(opts: DirectDeckOptions): Uint8Array {
  const mtime = fixedZipDate();
  const files: Record<string, Uint8Array> = {};
  const addXml = (path: string, xml: string) => {
    files[path] = strToU8(xml);
  };

  const embeddedFonts = opts.embeddedFonts ?? [];
  const presRels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>',
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>',
    '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>',
    '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>',
    '<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>',
    '<Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>',
    '<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>',
  ];

  let nextRid = 9;
  let nextFontIdx = 1;
  const embeddedFontXmls: string[] = [];

  for (const font of embeddedFonts) {
    const styleTags: string[] = [];
    if (font.regular) {
      const rid = `rId${nextRid++}`;
      const file = `fonts/font${nextFontIdx++}.fntdata`;
      files[`ppt/${file}`] = font.regular;
      presRels.push(
        `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="${file}"/>`,
      );
      styleTags.push(`<p:regular r:id="${rid}"/>`);
    }
    if (font.bold) {
      const rid = `rId${nextRid++}`;
      const file = `fonts/font${nextFontIdx++}.fntdata`;
      files[`ppt/${file}`] = font.bold;
      presRels.push(
        `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="${file}"/>`,
      );
      styleTags.push(`<p:bold r:id="${rid}"/>`);
    }
    if (styleTags.length > 0) {
      embeddedFontXmls.push(
        `<p:embeddedFont><p:font typeface="${escapeXml(font.typeface)}" charset="0"/>${styleTags.join("")}</p:embeddedFont>`,
      );
    }
  }

  const hasFonts = embeddedFontXmls.length > 0;
  const presAttrs = hasFonts ? ' embedTrueTypeFonts="1" saveSubsetFonts="0"' : "";
  const embeddedFontLstXml = hasFonts
    ? `<p:embeddedFontLst>${embeddedFontXmls.join("")}</p:embeddedFontLst>`
    : "";

  addXml("[Content_Types].xml", buildContentTypes(hasFonts));
  addXml(
    "_rels/.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
  );
  addXml(
    "ppt/presentation.xml",
    `${xmlHeader()}<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" rtl="1"${presAttrs}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst><p:sldSz cx="${SLIDE_WIDTH_EMU}" cy="${SLIDE_HEIGHT_EMU}"/><p:notesSz cx="${SLIDE_HEIGHT_EMU}" cy="${SLIDE_WIDTH_EMU}"/>${embeddedFontLstXml}<p:defaultTextStyle><a:defPPr><a:defRPr lang="fa-IR"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
  );
  addXml(
    "ppt/_rels/presentation.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join("")}</Relationships>`,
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
  addXml("ppt/theme/theme1.xml", buildTheme());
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

  addXml("ppt/slides/slide1.xml", buildSlide1());
  addXml("ppt/slides/slide2.xml", buildSlide2(opts.codeLines));
  addXml("ppt/slides/slide3.xml", buildSlide3());
  for (const n of [1, 2, 3]) {
    addXml(
      `ppt/slides/_rels/slide${n}.xml.rels`,
      `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
    );
  }

  // Sort keys so archive entry order is strictly deterministic.
  const ordered: Record<string, Uint8Array> = {};
  for (const k of Object.keys(files).sort()) {
    const val = files[k];
    if (val) ordered[k] = val;
  }
  return zipSync(ordered, { level: 6, mtime });
}
