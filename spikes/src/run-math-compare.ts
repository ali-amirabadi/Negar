import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { strToU8, zipSync } from "fflate";
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import { AllPackages } from "mathjax-full/js/input/tex/AllPackages.js";
import temml from "temml";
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

interface MathFixture {
  id: string;
  labelFa: string;
  latex: string;
  fallbackText: string;
  ommlInner: string;
  boxHIn: number;
}

const MATH_FONT = "Cambria Math";

function mRun(text: string, opts: { normal?: boolean; fa?: boolean; sizePt?: number } = {}): string {
  const sz = Math.round((opts.sizePt ?? 17) * 100);
  const rPr = opts.normal ? "<m:rPr><m:nor/></m:rPr>" : "";
  const lang = opts.fa ? "fa-IR" : "en-US";
  const font = opts.fa
    ? `<a:latin typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/>`
    : `<a:latin typeface="${MATH_FONT}"/>`;
  return (
    `<m:r>${rPr}<a:rPr lang="${lang}" sz="${sz}">` +
    `<a:solidFill><a:srgbClr val="${COLORS.ink}"/></a:solidFill>${font}</a:rPr>` +
    `<m:t>${escapeXml(text)}</m:t></m:r>`
  );
}

function mFrac(num: string, den: string): string {
  return `<m:f><m:fPr><m:type m:val="bar"/></m:fPr><m:num>${num}</m:num><m:den>${den}</m:den></m:f>`;
}

function mSub(base: string, sub: string): string {
  return `<m:sSub><m:e>${base}</m:e><m:sub>${sub}</m:sub></m:sSub>`;
}

function mSup(base: string, sup: string): string {
  return `<m:sSup><m:e>${base}</m:e><m:sup>${sup}</m:sup></m:sSup>`;
}

function mDelim(inner: string, begChr = "(", endChr = ")"): string {
  return `<m:d><m:dPr><m:begChr m:val="${escapeXml(begChr)}"/><m:endChr m:val="${escapeXml(endChr)}"/></m:dPr><m:e>${inner}</m:e></m:d>`;
}

const FIXTURES: MathFixture[] = [
  {
    id: "frac",
    labelFa: "۱) کسر",
    latex: String.raw`\frac{a + b}{c - d}`,
    fallbackText: "(a + b) / (c - d)",
    ommlInner: mFrac(mRun("a+b"), mRun("c−d")),
    boxHIn: 0.72,
  },
  {
    id: "sum",
    labelFa: "۲) جمع (Summation)",
    latex: String.raw`\sum_{i=1}^{n} i^2 = \frac{n(n+1)(2n+1)}{6}`,
    fallbackText: "sum(i=1..n) i^2 = n(n+1)(2n+1)/6",
    ommlInner:
      `<m:nary><m:naryPr><m:chr m:val="∑"/><m:limLoc m:val="undOvr"/></m:naryPr>` +
      `<m:sub>${mRun("i=1")}</m:sub><m:sup>${mRun("n")}</m:sup>` +
      `<m:e>${mSup(mRun("i"), mRun("2"))}</m:e></m:nary>` +
      mRun("=") +
      mFrac(mRun("n(n+1)(2n+1)"), mRun("6")),
    boxHIn: 0.85,
  },
  {
    id: "lim",
    labelFa: "۳) حد (Limit)",
    latex: String.raw`\lim_{x \to 0} \frac{\sin x}{x} = 1`,
    fallbackText: "lim(x->0) sin(x)/x = 1",
    ommlInner:
      `<m:limLow><m:e>${mRun("lim", { normal: true })}</m:e><m:lim>${mRun("x→0")}</m:lim></m:limLow>` +
      mFrac(`${mRun("sin", { normal: true })} ${mRun("x")}`, mRun("x")) +
      mRun("=1"),
    boxHIn: 0.75,
  },
  {
    id: "matrix",
    labelFa: "۴) ماتریس",
    latex: String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`,
    fallbackText: "[[a, b], [c, d]]",
    ommlInner: mDelim(
      `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="2"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>` +
        `<m:mr><m:e>${mRun("a")}</m:e><m:e>${mRun("b")}</m:e></m:mr>` +
        `<m:mr><m:e>${mRun("c")}</m:e><m:e>${mRun("d")}</m:e></m:mr></m:m>`,
      "(",
      ")",
    ),
    boxHIn: 0.85,
  },
  {
    id: "subsup",
    labelFa: "۵) اندیس و توان",
    latex: String.raw`T_k(n) = 2T_{k-1}\!\left(\frac{n}{2}\right) + O(n^2)`,
    fallbackText: "T_k(n) = 2 T_{k-1}(n/2) + O(n^2)",
    ommlInner:
      mSub(mRun("T"), mRun("k")) +
      mDelim(mRun("n")) +
      mRun("=2") +
      mSub(mRun("T"), mRun("k−1")) +
      mDelim(mFrac(mRun("n"), mRun("2"))) +
      mRun("+O") +
      mDelim(mSup(mRun("n"), mRun("2"))),
    boxHIn: 0.78,
  },
  {
    id: "persian-text",
    labelFa: "۶) متن فارسی داخل \\text{...}",
    latex: String.raw`f(n) = \begin{cases} 1 & \text{اگر } n \le 1 \\ f(n-1) + f(n-2) & \text{در غیر این صورت} \end{cases}`,
    fallbackText: "f(n) = { 1 if n<=1; f(n-1)+f(n-2) otherwise }",
    ommlInner:
      mRun("f(n)=") +
      mDelim(
        `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="2"/><m:mcJc m:val="left"/></m:mcPr></m:mc></m:mcs></m:mPr>` +
          `<m:mr><m:e>${mRun("1")}</m:e><m:e>${mRun("اگر ", { normal: true, fa: true })}${mRun("n≤1")}</m:e></m:mr>` +
          `<m:mr><m:e>${mRun("f(n−1)+f(n−2)")}</m:e><m:e>${mRun("در غیر این صورت", { normal: true, fa: true })}</m:e></m:mr></m:m>`,
        "{",
        "",
      ),
    boxHIn: 0.92,
  },
];

const INLINE_LATEX = String.raw`O(n \log n)`;
const INLINE_LATEX_2 = String.raw`T(n) = 2T(n/2) + n`;

function xmlHeader(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
}

function faRun(text: string, sizePt = 15, bold = false, color: string = COLORS.ink): string {
  const sz = Math.round(sizePt * 100);
  const b = bold ? ' b="1"' : "";
  return (
    `<a:r><a:rPr lang="fa-IR" sz="${sz}"${b} dirty="0">` +
    `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` +
    `<a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/>` +
    `</a:rPr><a:t>${escapeXml(text)}</a:t></a:r>`
  );
}

function enRun(text: string, sizePt = 14, bold = false, color: string = COLORS.ink): string {
  const sz = Math.round(sizePt * 100);
  const b = bold ? ' b="1"' : "";
  return (
    `<a:r><a:rPr lang="en-US" sz="${sz}"${b} dirty="0">` +
    `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` +
    `<a:latin typeface="Segoe UI"/><a:ea typeface="Segoe UI"/><a:cs typeface="${FONTS.persian}"/>` +
    `</a:rPr><a:t>${escapeXml(text)}</a:t></a:r>`
  );
}

function shapeXml(opts: {
  id: number;
  name: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  fill?: string;
  border?: string;
  rounded?: boolean;
  paragraphsXml: string;
  anchor?: "t" | "ctr" | "b";
}): string {
  const geom = opts.rounded ? "roundRect" : "rect";
  const avLst = opts.rounded ? '<a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst>' : "<a:avLst/>";
  const fillXml = opts.fill ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>` : "<a:noFill/>";
  const lnXml = opts.border
    ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${opts.border}"/></a:solidFill></a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/>` +
    `<a:ext cx="${inToEmu(opts.wIn)}" cy="${inToEmu(opts.hIn)}"/></a:xfrm>` +
    `<a:prstGeom prst="${geom}">${avLst}</a:prstGeom>${fillXml}${lnXml}</p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="${inToEmu(0.12)}" rIns="${inToEmu(0.12)}" tIns="${inToEmu(0.05)}" bIns="${inToEmu(0.05)}" anchor="${opts.anchor ?? "ctr"}"><a:noAutofit/></a:bodyPr>` +
    `<a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`
  );
}

function ommlDisplayShape(opts: {
  id: number;
  name: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  ommlInner: string;
  fallbackText: string;
}): string {
  const choice = shapeXml({
    id: opts.id,
    name: opts.name,
    xIn: opts.xIn,
    yIn: opts.yIn,
    wIn: opts.wIn,
    hIn: opts.hIn,
    fill: COLORS.white,
    border: COLORS.borderLight,
    rounded: true,
    paragraphsXml:
      `<a:p><a:pPr algn="ctr"/>` +
      `<a14:m><m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">` +
      `<m:oMathParaPr><m:jc m:val="centerGroup"/></m:oMathParaPr>` +
      `<m:oMath>${opts.ommlInner}</m:oMath>` +
      `</m:oMathPara></a14:m><a:endParaRPr lang="en-US"/></a:p>`,
  });
  const fallback = shapeXml({
    id: opts.id + 100,
    name: `${opts.name}_Fallback`,
    xIn: opts.xIn,
    yIn: opts.yIn,
    wIn: opts.wIn,
    hIn: opts.hIn,
    fill: COLORS.white,
    border: COLORS.borderLight,
    rounded: true,
    paragraphsXml: `<a:p><a:pPr algn="ctr"/>${faRun(opts.fallbackText, 13)}<a:endParaRPr lang="en-US"/></a:p>`,
  });
  return (
    `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
    `<mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${choice}</mc:Choice>` +
    `<mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`
  );
}

function picWithSvgXml(opts: {
  id: number;
  name: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  pngRid: string;
  svgRid: string;
}): string {
  return (
    `<p:pic><p:nvPicPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${opts.pngRid}"><a:extLst>` +
    `<a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}">` +
    `<asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${opts.svgRid}"/>` +
    `</a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/>` +
    `<a:ext cx="${inToEmu(opts.wIn)}" cy="${inToEmu(opts.hIn)}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}

function slideShell(shapesXml: string): string {
  return (
    `${xmlHeader()}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
    `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" ` +
    `xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
    `<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${COLORS.paper}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` +
    `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
    `${shapesXml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  );
}

interface RenderedSvg {
  svg: string;
  png: Uint8Array;
  widthPx: number;
  heightPx: number;
}

async function renderLatexSvgsAndPngs(): Promise<{
  display: Map<string, RenderedSvg>;
  inline1: RenderedSvg;
  inline2: RenderedSvg;
  mathjaxMs: number;
  temmlMs: number;
}> {
  const temmlStart = Date.now();
  for (const f of FIXTURES) {
    const mml = temml.renderToString(f.latex, { displayMode: true });
    if (!mml.includes("<math")) throw new Error(`temml failed for ${f.id}`);
  }
  temml.renderToString(INLINE_LATEX, { displayMode: false });
  temml.renderToString(INLINE_LATEX_2, { displayMode: false });
  const temmlMs = Date.now() - temmlStart;

  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  const tex = new TeX({ packages: AllPackages });
  const svgOut = new SVG({ fontCache: "none" });
  const doc = mathjax.document("", { InputJax: tex, OutputJax: svgOut });

  const mjStart = Date.now();
  const rawSvgs = new Map<string, string>();
  const toSvg = (latex: string, display: boolean): string => {
    const node = doc.convert(latex, { display });
    const inner = adaptor.innerHTML(node);
    const svgStart = inner.indexOf("<svg ");
    const svgEnd = inner.lastIndexOf("</svg>");
    if (svgStart === -1 || svgEnd === -1) {
      throw new Error(`MathJax did not emit <svg> for ${latex}`);
    }
    let svg = inner.slice(svgStart, svgEnd + 6).replaceAll("currentColor", `#${COLORS.ink}`);
    const openEnd = svg.indexOf(">");
    let openTag = svg.slice(0, openEnd + 1);
    if (!openTag.includes('xmlns="http://www.w3.org/2000/svg"')) {
      openTag = openTag.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
    }
    svg = openTag + svg.slice(openEnd + 1);
    // Replace ex units with explicit px matching viewBox aspect ratio for PowerPoint SVG importer compatibility.
    const vbMatch = /viewBox="([^"]+)"/.exec(svg);
    if (vbMatch?.[1]) {
      const nums = vbMatch[1].trim().split(/\s+/).map(Number);
      const vbW = nums[2] ?? 1000;
      const vbH = nums[3] ?? 400;
      const pxH = Math.max(24, Math.round(vbH / 16));
      const pxW = Math.max(24, Math.round((vbW / Math.max(1, vbH)) * pxH));
      svg = svg
        .replace(/\bwidth="[^"]+"/, `width="${pxW}"`)
        .replace(/\bheight="[^"]+"/, `height="${pxH}"`)
        .replace(/\sstyle="[^"]*"/, "");
    }
    return `<?xml version="1.0" encoding="UTF-8"?>${svg}`;
  };
  for (const f of FIXTURES) {
    rawSvgs.set(f.id, toSvg(f.latex, true));
  }
  rawSvgs.set("inline1", toSvg(INLINE_LATEX, false));
  rawSvgs.set("inline2", toSvg(INLINE_LATEX_2, false));
  const mathjaxMs = Date.now() - mjStart;

  const { chromium } = await import("../../node_modules/playwright/index.mjs");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ deviceScaleFactor: 3 });

  const rendered = new Map<string, RenderedSvg>();
  try {
    for (const [key, svg] of rawSvgs.entries()) {
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        html,body{margin:0;padding:4px;background:transparent;display:inline-block}
        svg{display:block;font-size:28px;color:#${COLORS.ink}}
      </style></head><body>${svg}</body></html>`;
      await page.setContent(html, { waitUntil: "load" });
      const box = await page.locator("body").boundingBox();
      const w = Math.max(24, Math.ceil(box?.width ?? 120));
      const h = Math.max(18, Math.ceil(box?.height ?? 40));
      await page.setViewportSize({ width: w, height: h });
      const pngBuf = await page.screenshot({ omitBackground: true });
      rendered.set(key, {
        svg,
        png: new Uint8Array(pngBuf),
        widthPx: w,
        heightPx: h,
      });
    }
  } finally {
    await browser.close();
  }

  const inline1 = rendered.get("inline1");
  const inline2 = rendered.get("inline2");
  if (!inline1 || !inline2) throw new Error("missing inline renders");
  rendered.delete("inline1");
  rendered.delete("inline2");
  return { display: rendered, inline1, inline2, mathjaxMs, temmlMs };
}

async function main(): Promise<void> {
  const { display, inline1, inline2, mathjaxMs, temmlMs } = await renderLatexSvgsAndPngs();

  const files: Record<string, Uint8Array> = {};
  const addXml = (p: string, xml: string) => {
    files[p] = strToU8(xml);
  };

  // Slide 1: Editable Native OMML (2 columns of 3 display equations)
  let s1Shapes = shapeXml({
    id: 2,
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: SLIDE_WIDTH_IN,
    hIn: 0.1,
    fill: COLORS.violet,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
  });
  s1Shapes += shapeXml({
    id: 3,
    name: "Title1",
    xIn: 0.7,
    yIn: 0.28,
    wIn: 11.933,
    hIn: 0.7,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("۱) معادله‌ی بومی و قابل‌ویرایش PowerPoint (OMML — a14:m)", 22, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });
  s1Shapes += shapeXml({
    id: 4,
    name: "Sub1",
    xIn: 0.7,
    yIn: 0.88,
    wIn: 11.933,
    hIn: 0.4,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("روی هر فرمول کلیک کنید: باید در ویرایشگر Equation پاورپوینت قابل ویرایش باشد.", 13, false, COLORS.muted)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  let nextId = 10;
  for (let i = 0; i < FIXTURES.length; i += 1) {
    const f = FIXTURES[i];
    if (!f) continue;
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const xIn = col === 0 ? 6.8 : 0.7;
    const yBase = 1.45 + row * 1.85;
    const labelRuns1 =
      f.id === "persian-text"
        ? faRun("۶) متن فارسی داخل ", 14, true, COLORS.violet) +
          enRun("\\text{...}", 14, true, COLORS.violet)
        : faRun(f.labelFa, 14, true, COLORS.violet);
    s1Shapes += shapeXml({
      id: nextId++,
      name: `Lbl_${f.id}`,
      xIn,
      yIn: yBase,
      wIn: 5.8,
      hIn: 0.4,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${labelRuns1}<a:endParaRPr lang="fa-IR"/></a:p>`,
    });
    s1Shapes += ommlDisplayShape({
      id: nextId++,
      name: `Omml_${f.id}`,
      xIn,
      yIn: yBase + 0.42,
      wIn: 5.8,
      hIn: Math.max(1.05, f.boxHIn + 0.25),
      ommlInner: f.ommlInner,
      fallbackText: f.fallbackText,
    });
  }

  // Slide 2: MathJax SVG + PNG fallback (`asvg:svgBlip`)
  let s2Shapes = shapeXml({
    id: 2,
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: SLIDE_WIDTH_IN,
    hIn: 0.1,
    fill: COLORS.turquoise,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
  });
  s2Shapes += shapeXml({
    id: 3,
    name: "Title2",
    xIn: 0.7,
    yIn: 0.28,
    wIn: 11.933,
    hIn: 0.7,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("۲) مقایسه‌ی تصویر برداری MathJax SVG + PNG fallback (غیرقابل ویرایش)", 22, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });
  s2Shapes += shapeXml({
    id: 4,
    name: "Sub2",
    xIn: 0.7,
    yIn: 0.88,
    wIn: 11.933,
    hIn: 0.4,
    paragraphsXml:
      `<a:p><a:pPr algn="r" rtl="1"/>` +
      faRun("همان ۶ فرمول با کیفیت برداری (", 13, false, COLORS.muted) +
      enRun("asvg:svgBlip + PNG 3x", 13, false, COLORS.muted) +
      faRun(")؛ دقت کنید متن فارسی مورد ۶ چطور رندر می‌شود.", 13, false, COLORS.muted) +
      `<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const s2Rels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
  ];
  let mediaIdx = 1;
  let s2Rid = 2;
  let totalSvgBytes = 0;
  let totalPngBytes = 0;

  for (let i = 0; i < FIXTURES.length; i += 1) {
    const f = FIXTURES[i];
    if (!f) continue;
    const item = display.get(f.id);
    if (!item) continue;
    const col = i < 3 ? 0 : 1;
    const row = i % 3;
    const xIn = col === 0 ? 6.8 : 0.7;
    const yBase = 1.45 + row * 1.85;
    const labelRuns =
      f.id === "persian-text"
        ? faRun("۶) متن فارسی داخل ", 14, true, COLORS.ink) + enRun("\\text{...}", 14, true, COLORS.ink)
        : faRun(f.labelFa, 14, true, COLORS.ink);
    s2Shapes += shapeXml({
      id: nextId++,
      name: `SvgLbl_${f.id}`,
      xIn,
      yIn: yBase,
      wIn: 5.8,
      hIn: 0.4,
      paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${labelRuns}<a:endParaRPr lang="fa-IR"/></a:p>`,
    });
    s2Shapes += shapeXml({
      id: nextId++,
      name: `SvgCard_${f.id}`,
      xIn,
      yIn: yBase + 0.42,
      wIn: 5.8,
      hIn: 1.15,
      fill: COLORS.white,
      border: COLORS.borderLight,
      rounded: true,
      paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
    });

    const pngName = `image${mediaIdx++}.png`;
    const svgName = `image${mediaIdx++}.svg`;
    files[`ppt/media/${pngName}`] = item.png;
    files[`ppt/media/${svgName}`] = strToU8(item.svg);
    totalPngBytes += item.png.byteLength;
    totalSvgBytes += Buffer.byteLength(item.svg, "utf8");
    const pngRid = `rId${s2Rid++}`;
    const svgRid = `rId${s2Rid++}`;
    s2Rels.push(
      `<Relationship Id="${pngRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${pngName}"/>`,
      `<Relationship Id="${svgRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${svgName}"/>`,
    );

    const ratio = item.widthPx / Math.max(1, item.heightPx);
    let drawH = Math.min(0.88, 5.2 / ratio);
    let drawW = drawH * ratio;
    if (drawW > 5.2) {
      drawW = 5.2;
      drawH = drawW / ratio;
    }
    const px = xIn + (5.8 - drawW) / 2;
    const py = yBase + 0.42 + (1.15 - drawH) / 2;
    s2Shapes += picWithSvgXml({
      id: nextId++,
      name: `SvgPic_${f.id}`,
      xIn: px,
      yIn: py,
      wIn: drawW,
      hIn: drawH,
      pngRid,
      svgRid,
    });
  }

  // Slide 3: Inline math inside Persian sentence (OMML vs SVG side-by-side)
  let s3Shapes = shapeXml({
    id: 2,
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: SLIDE_WIDTH_IN,
    hIn: 0.1,
    fill: COLORS.saffron,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
  });
  s3Shapes += shapeXml({
    id: 3,
    name: "Title3",
    xIn: 0.7,
    yIn: 0.4,
    wIn: 11.933,
    hIn: 0.7,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("۳) فرمول درون‌خطی وسط جمله‌ی فارسی (Inline)", 22, true)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });
  s3Shapes += shapeXml({
    id: 4,
    name: "Lbl3a",
    xIn: 0.7,
    yIn: 1.45,
    wIn: 11.933,
    hIn: 0.45,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("الف) OMML درون‌خطی (یک پاراگراف بومی و قابل ویرایش):", 16, true, COLORS.violet)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const inlineChoice = shapeXml({
    id: 5,
    name: "InlineOmml",
    xIn: 0.7,
    yIn: 2.0,
    wIn: 11.933,
    hIn: 1.3,
    fill: COLORS.white,
    border: COLORS.borderLight,
    rounded: true,
    paragraphsXml:
      `<a:p><a:pPr algn="r" rtl="1"/>` +
      faRun("پیچیدگی الگوریتم برابر با ", 20) +
      `<a14:m><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">` +
      `${mRun("O(n ", { sizePt: 20 })}${mRun("log", { normal: true, sizePt: 20 })}${mRun(" n)", { sizePt: 20 })}` +
      `</m:oMath></a14:m>` +
      faRun(" و رابطه‌ی بازگشتی ", 20) +
      `<a14:m><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">` +
      `${mRun("T(n)=2T(n/2)+n", { sizePt: 20 })}` +
      `</m:oMath></a14:m>` +
      faRun(" است.", 20) +
      `<a:endParaRPr lang="fa-IR" sz="2000"/></a:p>`,
  });
  const inlineFallback = shapeXml({
    id: 105,
    name: "InlineOmml_Fallback",
    xIn: 0.7,
    yIn: 2.0,
    wIn: 11.933,
    hIn: 1.3,
    fill: COLORS.white,
    border: COLORS.borderLight,
    rounded: true,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("پیچیدگی الگوریتم برابر با O(n log n) و رابطه‌ی بازگشتی T(n) = 2T(n/2) + n است.", 20)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });
  s3Shapes +=
    `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
    `<mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${inlineChoice}</mc:Choice>` +
    `<mc:Fallback>${inlineFallback}</mc:Fallback></mc:AlternateContent>`;

  s3Shapes += shapeXml({
    id: 6,
    name: "Lbl3b",
    xIn: 0.7,
    yIn: 3.75,
    wIn: 11.933,
    hIn: 0.45,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("ب) نمایش کنار هم با SVG/PNG (تراز خط‌کرسی باید دستی محاسبه شود):", 16, true, COLORS.ink)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });
  s3Shapes += shapeXml({
    id: 7,
    name: "InlineSvgCard",
    xIn: 0.7,
    yIn: 4.3,
    wIn: 11.933,
    hIn: 1.3,
    fill: COLORS.white,
    border: COLORS.borderLight,
    rounded: true,
    paragraphsXml: `<a:p><a:pPr algn="r" rtl="1"/>${faRun("پیچیدگی الگوریتم برابر با                    و رابطه‌ی بازگشتی                               است.", 20)}<a:endParaRPr lang="fa-IR"/></a:p>`,
  });

  const s3Rels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
  ];
  const in1Png = `image${mediaIdx++}.png`;
  const in1Svg = `image${mediaIdx++}.svg`;
  const in2Png = `image${mediaIdx++}.png`;
  const in2Svg = `image${mediaIdx++}.svg`;
  files[`ppt/media/${in1Png}`] = inline1.png;
  files[`ppt/media/${in1Svg}`] = strToU8(inline1.svg);
  files[`ppt/media/${in2Png}`] = inline2.png;
  files[`ppt/media/${in2Svg}`] = strToU8(inline2.svg);
  s3Rels.push(
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${in1Png}"/>`,
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${in1Svg}"/>`,
    `<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${in2Png}"/>`,
    `<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${in2Svg}"/>`,
  );
  s3Shapes += picWithSvgXml({
    id: 8,
    name: "InlineSvg1",
    xIn: 7.45,
    yIn: 4.74,
    wIn: 1.5,
    hIn: 0.42,
    pngRid: "rId2",
    svgRid: "rId3",
  });
  s3Shapes += picWithSvgXml({
    id: 9,
    name: "InlineSvg2",
    xIn: 2.35,
    yIn: 4.74,
    wIn: 2.55,
    hIn: 0.42,
    pngRid: "rId4",
    svgRid: "rId5",
  });

  // Boilerplate OOXML parts
  addXml(
    "[Content_Types].xml",
    `${xmlHeader()}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="png" ContentType="image/png"/>` +
      `<Default Extension="svg" ContentType="image/svg+xml"/>` +
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      `<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>` +
      `<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>` +
      `<Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>` +
      `<Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>` +
      `<Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>` +
      `<Override PartName="/ppt/slides/slide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>` +
      `</Types>`,
  );
  addXml(
    "_rels/.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
  );
  addXml(
    "ppt/presentation.xml",
    `${xmlHeader()}<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
      `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" rtl="1">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst>` +
      `<p:sldSz cx="${SLIDE_WIDTH_EMU}" cy="${SLIDE_HEIGHT_EMU}"/>` +
      `<p:notesSz cx="${SLIDE_HEIGHT_EMU}" cy="${SLIDE_WIDTH_EMU}"/>` +
      `<p:defaultTextStyle><a:defPPr><a:defRPr lang="fa-IR"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
  );
  addXml(
    "ppt/_rels/presentation.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>` +
      `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>` +
      `<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>` +
      `<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>` +
      `<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>` +
      `<Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>` +
      `<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>` +
      `</Relationships>`,
  );
  addXml(
    "ppt/presProps.xml",
    `${xmlHeader()}<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`,
  );
  addXml(
    "ppt/viewProps.xml",
    `${xmlHeader()}<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`,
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
  addXml("ppt/slides/slide1.xml", slideShell(s1Shapes));
  addXml("ppt/slides/slide2.xml", slideShell(s2Shapes));
  addXml("ppt/slides/slide3.xml", slideShell(s3Shapes));
  addXml(
    "ppt/slides/_rels/slide1.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
  );
  addXml(
    "ppt/slides/_rels/slide2.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s2Rels.join("")}</Relationships>`,
  );
  addXml(
    "ppt/slides/_rels/slide3.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s3Rels.join("")}</Relationships>`,
  );

  const ordered: Record<string, Uint8Array> = {};
  for (const k of Object.keys(files).sort()) {
    const v = files[k];
    if (v) ordered[k] = v;
  }
  const pptx = zipSync(ordered, { level: 6, mtime: fixedZipDate() });
  const outDir = resolve("../out");
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, "spike-math-compare.pptx");
  writeFileSync(outPath, pptx);

  const { XMLValidator } = await import("fast-xml-parser");
  const svgErrors: string[] = [];
  for (const [k, v] of Object.entries(files)) {
    if (k.endsWith(".svg")) {
      const text = Buffer.from(v).toString("utf8");
      const valid = XMLValidator.validate(text);
      if (valid !== true) {
        svgErrors.push(`${k}: ${valid.err.msg}`);
      }
    }
  }
  const { validateOoxmlBuffer } = await import("../../packages/pptx/dist/index.js");
  const check = validateOoxmlBuffer(pptx, "spike-math-compare.pptx");
  console.log(
    JSON.stringify(
      {
        outPath,
        pptxBytes: pptx.byteLength,
        temmlMs,
        mathjaxMs,
        totalSvgBytes,
        totalPngBytes,
        svgXmlErrors: svgErrors,
        validatorOk: check.ok && svgErrors.length === 0,
        errors: check.errors,
        warnings: check.warnings,
        stats: check.stats,
      },
      null,
      2,
    ),
  );
}

await main();
