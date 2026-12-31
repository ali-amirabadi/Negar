import { expandTemplateVars, segmentBidiRuns, stripIsolates } from "@negar/bidi";
import {
  type AlgorithmElement,
  type BidiRun,
  CHROME_PROGRESS_HEIGHT_IN,
  type ChartElement,
  type CodeElement,
  createDiagnostic,
  type DeckIR,
  type Diagnostic,
  type DiagramElement,
  type HeadingElement,
  hasAnyDeckChrome,
  type ImageElement,
  type LayoutBox,
  type ListElement,
  type ListItem,
  type MathElement,
  type MemoryElement,
  type Paragraph,
  type QrElement,
  type ResolvedAsset,
  type ResolvedDirection,
  type ShapeElement,
  type SlideChrome,
  type SlideIR,
  type SourceLocation,
  type TableCell,
  type TableElement,
  type TextElement,
  type TextSpan,
  type ThemeTokens,
} from "@negar/core";
import { strToU8, zipSync } from "fflate";
import { PACKAGE_REL_TYPE, XLSX_CONTENT_TYPE } from "./chart-xlsx.ts";
import { relativeLuminance } from "./highlight.ts";
import { latexToOmml } from "./math-omml.ts";
import { renderAlgorithmShapes } from "./render-algorithm.ts";
import {
  buildChartPartEntry,
  CHART_CONTENT_TYPE,
  CHART_REL_TYPE,
  type ChartPartEntry,
  chartGraphicFrameXml,
} from "./render-chart.ts";
import { renderDiagramShapes } from "./render-diagram.ts";
import { renderMemoryShapes } from "./render-memory.ts";
import { renderQrShapes } from "./render-qr.ts";
import { buildSlideTimingXml, buildTransitionXml, type ResolvedAnimationTarget } from "./timing.ts";
import {
  computeCodePartWidthIn,
  DEFAULT_CODE_ADVANCE_RATIO,
  DEFAULT_CODE_FONT,
  escapeXml,
  fixedZipDate,
  inToEmu,
  PT_PER_INCH,
  parseHexColor,
  ptToEmu,
  ptToHundredths,
  solidFillXml,
  XML_HEADER,
} from "./xml.ts";

export interface RenderPptxOptions {
  /** Override code font explicitly written into OOXML (default: theme.typography.codeFont or "Courier New"). */
  readonly codeFont?: string;
  /** Advance width / upem for the code font (default: 0.6001 for Courier New). */
  readonly codeFontAdvanceRatio?: number;
  /** Advance width / upem for Persian glyphs inside code strings before inline comments (default: same as codeFontAdvanceRatio for Courier New). */
  readonly codePersianAdvanceRatio?: number;
  /** Tab stop width used to expand `\t` in emitted code runs and comment offset math (default: 4). */
  readonly tabSize?: number;
  /** Optional callback receiving structured diagnostics emitted during PPTX serialization (e.g. `NEG-MATH-001`). */
  readonly onDiagnostic?: (diagnostic: Diagnostic) => void;
}

export interface RenderPptxResult {
  readonly bytes: Uint8Array;
  readonly diagnostics: Diagnostic[];
}

interface MediaEntry {
  readonly ext: string;
  readonly mimeType: string;
  readonly fileName: string;
  readonly bytes: Uint8Array;
}

interface SlideRenderContext {
  readonly theme: ThemeTokens;
  readonly slideDir: ResolvedDirection;
  readonly totalSlides: number;
  readonly codeFont: string;
  readonly codeAdvanceRatio: number;
  readonly codePersianAdvanceRatio: number;
  readonly tabSize: number;
  readonly assetsById: Map<string, ResolvedAsset>;
  readonly assetsByPath: Map<string, ResolvedAsset>;
  readonly mediaEntries: MediaEntry[];
  readonly chartEntries: ChartPartEntry[];
  readonly chartOverrides: string[];
  readonly slideRels: string[];
  readonly slideLinkRelIds: Map<number, string>;
  readonly animatedTargets: Set<string>;
  readonly animationTargets: Map<string, ResolvedAnimationTarget>;
  readonly diagnostics: Diagnostic[];
  readonly onDiagnostic?: (diagnostic: Diagnostic) => void;
  nextShapeId: number;
  nextSlideRelId: number;
  allocShapeId(): number;
  allocSlideRelId(): string;
}

const SLIDE_HREF_RE = /^#slide-(\d+)$/;

function ensureInternalSlideLinkRel(
  href: string | undefined,
  ctx: SlideRenderContext,
): string | undefined {
  if (!href) return undefined;
  const match = SLIDE_HREF_RE.exec(href.trim());
  if (!match) return undefined;
  const targetNum = Number(match[1]);
  if (!Number.isInteger(targetNum) || targetNum < 1 || targetNum > ctx.totalSlides) {
    return undefined;
  }
  const existing = ctx.slideLinkRelIds.get(targetNum);
  if (existing) return existing;
  const rId = ctx.allocSlideRelId();
  ctx.slideLinkRelIds.set(targetNum, rId);
  ctx.slideRels.push(
    `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slide${targetNum}.xml"/>`,
  );
  return rId;
}

const MIME_TO_EXT = new Map<string, string>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
]);

function mapAlign(align: Paragraph["align"], dir: ResolvedDirection): "l" | "r" | "ctr" | "just" {
  switch (align) {
    case "center":
      return "ctr";
    case "justify":
      return "just";
    case "start":
      return dir === "rtl" ? "r" : "l";
    case "end":
      return dir === "rtl" ? "l" : "r";
    default:
      return dir === "rtl" ? "r" : "l";
  }
}

function resolveParaDir(para: Paragraph, slideDir: ResolvedDirection): ResolvedDirection {
  return para.dir === "auto" ? slideDir : para.dir;
}

function buildTextRunXml(
  text: string,
  opts: {
    sizePt: number;
    color: string;
    lang: "fa-IR" | "en-US";
    latinFont: string;
    csFont: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    strike?: boolean;
    hlinkRelId?: string;
  },
): string {
  const safeText = stripIsolates(text);
  if (safeText.length === 0) {
    return "";
  }
  const sz = ptToHundredths(opts.sizePt);
  const b = opts.bold ? ' b="1"' : "";
  const i = opts.italic ? ' i="1"' : "";
  const u = opts.underline ? ' u="sng"' : "";
  const strike = opts.strike ? ' strike="sngStrike"' : "";
  const eaFont = opts.latinFont;
  const hlinkXml = opts.hlinkRelId
    ? `<a:hlinkClick r:id="${opts.hlinkRelId}" action="ppaction://hlinksldjump"/>`
    : "";

  // Omit `altLang` to match native Windows PowerPoint XML (ADR-0002).
  // Place `<a:hlinkClick>` after `<a:cs>` per ECMA-376 CT_TextCharacterProperties sequence order.
  return (
    `<a:r><a:rPr lang="${opts.lang}" sz="${sz}"${b}${i}${u}${strike} dirty="0">` +
    `${solidFillXml(opts.color)}` +
    `<a:latin typeface="${escapeXml(opts.latinFont)}"/>` +
    `<a:ea typeface="${escapeXml(eaFont)}"/>` +
    `<a:cs typeface="${escapeXml(opts.csFont)}"/>` +
    `${hlinkXml}` +
    `</a:rPr><a:t>${escapeXml(safeText)}</a:t></a:r>`
  );
}

function spanToRuns(span: TextSpan, baseDir: ResolvedDirection): BidiRun[] {
  const baseLang = baseDir === "rtl" ? "fa-IR" : "en-US";
  if (span.style?.code) {
    return [{ text: stripIsolates(span.text), lang: "en-US", dir: "ltr" }];
  }
  if (span.runs && span.runs.length > 0) {
    return span.runs.map((r) => ({ ...r, text: stripIsolates(r.text) }));
  }
  return segmentBidiRuns(stripIsolates(span.text), baseLang);
}

interface ParagraphRunsResult {
  readonly xml: string;
  readonly fallbackXml: string;
  readonly hasMath: boolean;
}

function recordMathError(
  ctx: SlideRenderContext,
  latex: string,
  reason: string,
  location: SourceLocation,
): void {
  const diag = createDiagnostic(
    "NEG-MATH-001",
    "error",
    `Unsupported or invalid LaTeX math '${latex}': ${reason}. Inline math is OMML-only and never falls back to an image overlay (ADR-0003).`,
    location,
    "Simplify the LaTeX expression to supported OMML constructs or fix the syntax error.",
  );
  ctx.diagnostics.push(diag);
  ctx.onDiagnostic?.(diag);
}

function wrapAlternateContent(choiceXml: string, fallbackXml: string): string {
  return (
    `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
    `<mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${choiceXml}</mc:Choice>` +
    `<mc:Fallback>${fallbackXml}</mc:Fallback></mc:AlternateContent>`
  );
}

function buildParagraphRunsXml(
  paragraph: Paragraph,
  ctx: SlideRenderContext,
  opts: {
    sizePt: number;
    color: string;
    bold?: boolean;
    italic?: boolean;
    location?: SourceLocation;
  },
): ParagraphRunsResult {
  const dir = resolveParaDir(paragraph, ctx.slideDir);
  const persianFont = ctx.theme.typography.persianFont;
  const latinFont = ctx.theme.typography.latinFont;
  const parts: string[] = [];
  const fallbackParts: string[] = [];
  let hasMath = false;

  for (const span of paragraph.spans) {
    if (span.style?.math) {
      hasMath = true;
      const mathRes = latexToOmml(span.text, {
        display: false,
        sizePt: opts.sizePt,
        color: span.style.color ?? opts.color,
        persianFont,
        latinFont,
      });
      const fallbackRun = buildTextRunXml(span.text, {
        sizePt: opts.sizePt,
        color: span.style.color ?? opts.color,
        lang: "en-US",
        latinFont: "Cambria Math",
        csFont: persianFont,
        bold: Boolean(opts.bold || span.style.bold),
        italic: Boolean(opts.italic || span.style.italic),
      });
      fallbackParts.push(fallbackRun);
      if (mathRes.ok) {
        parts.push(`<a14:m>${mathRes.ommlXml}</a14:m>`);
      } else {
        recordMathError(ctx, span.text, mathRes.reason, opts.location ?? { line: 1, column: 1 });
        // ADR-0003: never fall back to an inline image overlay; keep readable plain text alongside NEG-MATH-001 error.
        parts.push(fallbackRun);
      }
      continue;
    }

    const runs = spanToRuns(span, dir);
    const isInlineCode = span.style?.code === true;
    const hlinkRelId = ensureInternalSlideLinkRel(span.style?.href, ctx);
    const inlineCodeColor =
      relativeLuminance(opts.color) > 0.45 ? "#C4B5FD" : ctx.theme.colors.primary;
    const color = span.style?.color ?? (isInlineCode ? inlineCodeColor : opts.color);
    for (const run of runs) {
      const latin = isInlineCode ? ctx.codeFont : run.lang === "fa-IR" ? persianFont : latinFont;
      const cs = isInlineCode ? ctx.codeFont : persianFont;
      const runXml = buildTextRunXml(run.text, {
        sizePt: isInlineCode ? Math.max(10, opts.sizePt - 1) : opts.sizePt,
        color,
        lang: run.lang,
        latinFont: latin,
        csFont: cs,
        bold: Boolean(opts.bold || span.style?.bold),
        italic: Boolean(opts.italic || span.style?.italic),
        underline: Boolean(span.style?.underline || (span.style?.href && !hlinkRelId)),
        strike: Boolean(span.style?.strikethrough),
        ...(hlinkRelId ? { hlinkRelId } : {}),
      });
      parts.push(runXml);
      fallbackParts.push(runXml);
    }
  }
  return { xml: parts.join(""), fallbackXml: fallbackParts.join(""), hasMath };
}

function rectShapeXml(opts: {
  id: number;
  name: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  fill?: string;
  fillOpacity?: number;
  borderColor?: string;
  borderWidthPt?: number;
  rounded?: boolean;
  geom?: "rect" | "roundRect" | "ellipse";
  paragraphsXml: string;
  anchor?: "t" | "ctr" | "b";
  lInsIn?: number;
  rInsIn?: number;
  tInsIn?: number;
  bInsIn?: number;
}): string {
  const geom = opts.geom ?? (opts.rounded ? "roundRect" : "rect");
  const avLst =
    geom === "roundRect" ? '<a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst>' : "<a:avLst/>";
  const fillXml = opts.fill ? solidFillXml(opts.fill, opts.fillOpacity) : "<a:noFill/>";
  const lnXml = opts.borderColor
    ? `<a:ln w="${ptToEmu(opts.borderWidthPt ?? 1)}">${solidFillXml(opts.borderColor)}</a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  const lIns = inToEmu(opts.lInsIn ?? 0);
  const rIns = inToEmu(opts.rInsIn ?? 0);
  const tIns = inToEmu(opts.tInsIn ?? 0);
  const bIns = inToEmu(opts.bInsIn ?? 0);
  const anchor = opts.anchor ?? "t";

  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/>` +
    `<a:ext cx="${inToEmu(Math.max(0.01, opts.wIn))}" cy="${inToEmu(Math.max(0.01, opts.hIn))}"/></a:xfrm>` +
    `<a:prstGeom prst="${geom}">${avLst}</a:prstGeom>${fillXml}${lnXml}</p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="${lIns}" rIns="${rIns}" tIns="${tIns}" bIns="${bIns}" anchor="${anchor}">` +
    `<a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`
  );
}

function shapeNameWithMorph(el: { readonly morphId?: string }, fallback: string): string {
  return el.morphId ? `!!${el.morphId}` : fallback;
}

function renderHeading(el: HeadingElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const id = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "sp" });
  const dir = resolveParaDir(el.paragraph, ctx.slideDir);
  const algn = mapAlign(el.paragraph.align, dir);
  const sizePt =
    el.fontSizePt ??
    (el.level === 1
      ? ctx.theme.typography.titleSizePt
      : el.level === 2
        ? ctx.theme.typography.headingSizePt
        : el.level === 3
          ? ctx.theme.typography.subtitleSizePt
          : ctx.theme.typography.bodySizePt);
  const color = el.color ?? ctx.theme.colors.ink;
  const anchor = el.anchor ?? (el.level === 1 ? "ctr" : "t");
  const runsRes = buildParagraphRunsXml(el.paragraph, ctx, {
    sizePt,
    color,
    bold: true,
    location: el.location,
  });
  const endLang = dir === "rtl" ? "fa-IR" : "en-US";
  const makePara = (inner: string): string =>
    `<a:p><a:pPr algn="${algn}" rtl="${dir === "rtl" ? "1" : "0"}"/>` +
    `${inner}<a:endParaRPr lang="${endLang}" sz="${ptToHundredths(sizePt)}"/></a:p>`;

  const choiceXml = rectShapeXml({
    id,
    name: shapeNameWithMorph(el, `Heading_${el.id}`),
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    paragraphsXml: makePara(runsRes.xml),
    anchor,
  });
  if (!runsRes.hasMath) {
    return choiceXml;
  }
  const fallbackXml = rectShapeXml({
    id: ctx.allocShapeId(),
    name: `HeadingFallback_${el.id}`,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    paragraphsXml: makePara(runsRes.fallbackXml),
    anchor,
  });
  return wrapAlternateContent(choiceXml, fallbackXml);
}

function renderText(el: TextElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const id = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "sp" });
  const sizePt = el.fontSizePt ?? ctx.theme.typography.bodySizePt;
  const color = el.color ?? ctx.theme.colors.ink;
  const anchor = el.anchor ?? "t";
  const lnSpcPct = Math.round(ctx.theme.typography.lineHeight * 100_000);

  let anyMath = false;
  const choiceParas: string[] = [];
  const fallbackParas: string[] = [];

  for (const p of el.paragraphs) {
    const dir = resolveParaDir(p, ctx.slideDir);
    const algn = mapAlign(p.align, dir);
    const endLang = dir === "rtl" ? "fa-IR" : "en-US";
    const runsRes = buildParagraphRunsXml(p, ctx, {
      sizePt,
      color,
      ...(el.bold ? { bold: true } : {}),
      ...(el.italic ? { italic: true } : {}),
      location: el.location,
    });
    if (runsRes.hasMath) anyMath = true;
    const prefix =
      `<a:p><a:pPr algn="${algn}" rtl="${dir === "rtl" ? "1" : "0"}">` +
      `<a:lnSpc><a:spcPct val="${lnSpcPct}"/></a:lnSpc></a:pPr>`;
    const suffix = `<a:endParaRPr lang="${endLang}" sz="${ptToHundredths(sizePt)}"/></a:p>`;
    choiceParas.push(`${prefix}${runsRes.xml}${suffix}`);
    fallbackParas.push(`${prefix}${runsRes.fallbackXml}${suffix}`);
  }

  const choiceXml = rectShapeXml({
    id,
    name: shapeNameWithMorph(el, `Text_${el.id}`),
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    anchor,
    paragraphsXml: choiceParas.join(""),
  });
  if (!anyMath) {
    return choiceXml;
  }
  const fallbackXml = rectShapeXml({
    id: ctx.allocShapeId(),
    name: `TextFallback_${el.id}`,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    anchor,
    paragraphsXml: fallbackParas.join(""),
  });
  return wrapAlternateContent(choiceXml, fallbackXml);
}

function flattenListParagraphs(
  items: readonly ListItem[],
  ordered: boolean,
  depth: number,
  ctx: SlideRenderContext,
  listDir: ResolvedDirection,
  listShapeId: number,
  pCounter: { value: number },
): { choice: string[]; fallback: string[]; hasMath: boolean } {
  const sizePt = Math.max(12, ctx.theme.typography.bodySizePt - depth * 1);
  const lnSpcPct = Math.round(ctx.theme.typography.lineHeight * 100_000);
  const indentEmu = 228_600;
  const marginEmu = inToEmu(ctx.theme.spacing.bulletIndentIn * (depth + 1));
  const choice: string[] = [];
  const fallback: string[] = [];
  let hasMath = false;

  for (const item of items) {
    ctx.animationTargets.set(item.id, {
      spid: listShapeId,
      kind: "sp",
      paragraphIndex: pCounter.value,
    });
    pCounter.value += 1;

    const dir = item.paragraph.dir === "auto" ? listDir : item.paragraph.dir;
    const isRtl = dir === "rtl";
    // ADR-0001: use marR (not marL) on RTL bullets.
    const marginAttr = isRtl
      ? `marR="${marginEmu}" indent="-${indentEmu}" algn="r" rtl="1"`
      : `marL="${marginEmu}" indent="-${indentEmu}" algn="l" rtl="0"`;
    const buXml = ordered
      ? `<a:buClr>${parseHexColor(ctx.theme.colors.primary).rgb ? `<a:srgbClr val="${parseHexColor(ctx.theme.colors.primary).rgb}"/>` : ""}</a:buClr><a:buAutoNum type="arabicPeriod"/>`
      : `<a:buClr><a:srgbClr val="${parseHexColor(ctx.theme.colors.primary).rgb}"/></a:buClr><a:buChar char="${depth === 0 ? "•" : "◦"}"/>`;
    const runsRes = buildParagraphRunsXml(item.paragraph, ctx, {
      sizePt,
      color: ctx.theme.colors.ink,
      location: item.location,
    });
    if (runsRes.hasMath) hasMath = true;
    const endLang = isRtl ? "fa-IR" : "en-US";
    const prefix =
      `<a:p><a:pPr ${marginAttr}><a:lnSpc><a:spcPct val="${lnSpcPct}"/></a:lnSpc>` +
      `<a:spcAft><a:spcPts val="400"/></a:spcAft>${buXml}</a:pPr>`;
    const suffix = `<a:endParaRPr lang="${endLang}" sz="${ptToHundredths(sizePt)}"/></a:p>`;
    choice.push(`${prefix}${runsRes.xml}${suffix}`);
    fallback.push(`${prefix}${runsRes.fallbackXml}${suffix}`);

    if (item.children) {
      for (const childList of item.children) {
        const childDir = childList.dir === "auto" ? listDir : childList.dir;
        const sub = flattenListParagraphs(
          childList.items,
          childList.ordered,
          depth + 1,
          ctx,
          childDir,
          listShapeId,
          pCounter,
        );
        if (sub.hasMath) hasMath = true;
        choice.push(...sub.choice);
        fallback.push(...sub.fallback);
      }
    }
  }
  return { choice, fallback, hasMath };
}

function renderList(el: ListElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const id = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "sp" });
  const listDir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const pCounter = { value: 0 };
  const built = flattenListParagraphs(el.items, el.ordered, 0, ctx, listDir, id, pCounter);

  const choiceXml = rectShapeXml({
    id,
    name: `List_${el.id}`,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    paragraphsXml: built.choice.join(""),
  });
  if (!built.hasMath) {
    return choiceXml;
  }
  const fallbackXml = rectShapeXml({
    id: ctx.allocShapeId(),
    name: `ListFallback_${el.id}`,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    paragraphsXml: built.fallback.join(""),
  });
  return wrapAlternateContent(choiceXml, fallbackXml);
}

function renderMathBlock(el: MathElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const id = ctx.allocShapeId();
  const fallbackId = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "sp" });
  const sizePt = Math.max(18, ctx.theme.typography.bodySizePt + 2);
  const mathRes = latexToOmml(el.latex, {
    display: true,
    sizePt,
    color: ctx.theme.colors.ink,
    persianFont: ctx.theme.typography.persianFont,
    latinFont: ctx.theme.typography.latinFont,
  });

  const fallbackRun = buildTextRunXml(el.latex, {
    sizePt: Math.max(12, sizePt - 4),
    color: mathRes.ok ? ctx.theme.colors.ink : ctx.theme.colors.error,
    lang: "en-US",
    latinFont: "Cambria Math",
    csFont: ctx.theme.typography.persianFont,
  });
  const fallbackXml = rectShapeXml({
    id: fallbackId,
    name: `MathFallback_${el.id}`,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    fill: ctx.theme.colors.surface,
    borderColor: mathRes.ok ? ctx.theme.colors.border : ctx.theme.colors.error,
    borderWidthPt: 1,
    rounded: true,
    anchor: "ctr",
    paragraphsXml: `<a:p><a:pPr algn="ctr"/>${fallbackRun}<a:endParaRPr lang="en-US"/></a:p>`,
  });

  if (!mathRes.ok) {
    recordMathError(ctx, el.latex, mathRes.reason, el.location);
    return rectShapeXml({
      id,
      name: `MathError_${el.id}`,
      xIn: box.rect.x,
      yIn: box.rect.y,
      wIn: box.rect.w,
      hIn: box.rect.h,
      fill: ctx.theme.colors.surface,
      borderColor: ctx.theme.colors.error,
      borderWidthPt: 1.5,
      rounded: true,
      anchor: "ctr",
      paragraphsXml: `<a:p><a:pPr algn="ctr"/>${fallbackRun}<a:endParaRPr lang="en-US"/></a:p>`,
    });
  }

  const choiceXml = rectShapeXml({
    id,
    name: `Math_${el.id}`,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    fill: ctx.theme.colors.surface,
    borderColor: ctx.theme.colors.border,
    borderWidthPt: 1,
    rounded: true,
    anchor: "ctr",
    paragraphsXml: `<a:p><a:pPr algn="ctr"/><a14:m>${mathRes.ommlXml}</a14:m><a:endParaRPr lang="en-US"/></a:p>`,
  });
  return wrapAlternateContent(choiceXml, fallbackXml);
}

function renderCode(el: CodeElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const wrapWholeBlock = ctx.animatedTargets.has(el.id);
  const outerGroupId = wrapWholeBlock ? ctx.allocShapeId() : undefined;
  const cardId = ctx.allocShapeId();
  ctx.animationTargets.set(
    el.id,
    outerGroupId !== undefined
      ? { spid: outerGroupId, kind: "grpSp" }
      : { spid: cardId, kind: "sp" },
  );
  const sizePt = el.fontSizePt ?? ctx.theme.typography.codeSizePt;
  const lineHIn = (sizePt / PT_PER_INCH) * ctx.theme.typography.codeLineHeight;
  const padIn = ctx.theme.spacing.boxPaddingIn;
  const highlightSet = new Set(el.highlightLines ?? []);

  const hasCallouts = Boolean(el.callouts && el.callouts.length > 0);
  const naturalCardH = Math.max(0.4, el.lines.length * lineHIn + padIn * 2);
  const cardH = hasCallouts ? Math.min(box.rect.h, naturalCardH) : box.rect.h;
  const parts: string[] = [];

  // Code card background rectangle
  parts.push(
    rectShapeXml({
      id: cardId,
      name:
        outerGroupId !== undefined
          ? `CodeCard_${el.id}`
          : shapeNameWithMorph(el, `CodeCard_${el.id}`),
      xIn: box.rect.x,
      yIn: box.rect.y,
      wIn: box.rect.w,
      hIn: cardH,
      fill: ctx.theme.colors.codeBackground,
      borderColor: ctx.theme.colors.codeBorder,
      borderWidthPt: 1.25,
      rounded: true,
      paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
    }),
  );

  const innerX = box.rect.x + padIn;
  const innerW = Math.max(0.5, box.rect.w - padIn * 2);
  const innerY = box.rect.y + padIn;

  // P3-1a: click-revealed step highlight bands (grouped per step, native editable shapes).
  if (el.steps && el.steps.length > 0) {
    for (let sIdx = 0; sIdx < el.steps.length; sIdx += 1) {
      const stepLines = el.steps[sIdx];
      if (!stepLines || stepLines.length === 0) continue;
      const stepGrpId = ctx.allocShapeId();
      const bandShapes: string[] = [];
      for (const ln of stepLines) {
        const ly = innerY + (ln - 1) * lineHIn;
        bandShapes.push(
          rectShapeXml({
            id: ctx.allocShapeId(),
            name: `CodeStepBand_${el.id}_${sIdx}_${ln}`,
            xIn: box.rect.x + 0.04,
            yIn: ly,
            wIn: Math.max(0.1, box.rect.w - 0.08),
            hIn: lineHIn,
            fill: "#6D4AFF",
            fillOpacity: 0.28,
            paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
          }),
        );
        bandShapes.push(
          rectShapeXml({
            id: ctx.allocShapeId(),
            name: `CodeStepBar_${el.id}_${sIdx}_${ln}`,
            xIn: box.rect.x + 0.04,
            yIn: ly,
            wIn: 0.05,
            hIn: lineHIn,
            fill: "#A78BFA",
            paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
          }),
        );
      }
      ctx.animationTargets.set(`${el.id}:step:${sIdx}`, { spid: stepGrpId, kind: "grpSp" });
      const gx = inToEmu(box.rect.x + 0.04);
      const gy = inToEmu(innerY);
      const gw = inToEmu(Math.max(0.1, box.rect.w - 0.08));
      const gh = inToEmu(Math.max(0.1, el.lines.length * lineHIn));
      parts.push(
        `<p:grpSp>` +
          `<p:nvGrpSpPr><p:cNvPr id="${stepGrpId}" name="${escapeXml(`CodeStepGroup_${el.id}_${sIdx}`)}"/>` +
          `<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
          `<p:grpSpPr><a:xfrm><a:off x="${gx}" y="${gy}"/><a:ext cx="${gw}" cy="${gh}"/>` +
          `<a:chOff x="${gx}" y="${gy}"/><a:chExt cx="${gw}" cy="${gh}"/></a:xfrm></p:grpSpPr>` +
          `${bandShapes.join("")}</p:grpSp>`,
      );
    }
  }

  for (let idx = 0; idx < el.lines.length; idx += 1) {
    const line = el.lines[idx];
    if (!line) continue;
    const lineY = innerY + idx * lineHIn;

    if (highlightSet.has(line.lineNumber)) {
      const hlId = ctx.allocShapeId();
      parts.push(
        rectShapeXml({
          id: hlId,
          name: `CodeHL_${el.id}_${line.lineNumber}`,
          xIn: box.rect.x + 0.04,
          yIn: lineY,
          wIn: Math.max(0.1, box.rect.w - 0.08),
          hIn: lineHIn,
          fill: "#6D4AFF2E",
          paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
        }),
      );
    }

    const hasPersianInlineComment = line.comment?.hasPersian && line.comment.startCharIndex > 0;

    if (!hasPersianInlineComment || !line.comment) {
      // Standard single LTR code line (tabs expanded to 4-column spaces for viewer parity).
      const runs = buildCodeRunsSlice(
        line,
        line.raw.length,
        ctx,
        sizePt,
        ctx.theme.codePalette.foreground,
      );
      const spId = ctx.allocShapeId();
      const pXml =
        `<a:p><a:pPr algn="l" rtl="0"/>` +
        `${runs}<a:endParaRPr lang="en-US" sz="${ptToHundredths(sizePt)}"/></a:p>`;
      parts.push(
        rectShapeXml({
          id: spId,
          name: `CodeLine_${el.id}_${line.lineNumber}`,
          xIn: innerX,
          yIn: lineY,
          wIn: innerW,
          hIn: lineHIn,
          paragraphsXml: pXml,
          anchor: "ctr",
        }),
      );
      continue;
    }

    // ADR-0002 Method 3: group LTR `CodePart` (`code + // `) + separate RTL `CommentBox` inside `<p:grpSp>`.
    const splitIdx = line.comment.startCharIndex;
    const rawCodePart = line.raw.slice(0, splitIdx);
    const codePartWidthIn = computeCodePartWidthIn(
      rawCodePart,
      sizePt,
      ctx.codeAdvanceRatio,
      ctx.tabSize,
      ctx.codePersianAdvanceRatio,
    );
    const clampedCodeW = Math.min(innerW, Math.max(0.2, codePartWidthIn + 0.06));
    const commentX = innerX + Math.min(innerW - 0.25, codePartWidthIn);
    const commentW = Math.max(0.25, innerX + innerW - commentX);

    const grpId = ctx.allocShapeId();
    const codeSpId = ctx.allocShapeId();
    const commentSpId = ctx.allocShapeId();
    ctx.animationTargets.set(`${el.id}:line:${line.lineNumber}`, { spid: grpId, kind: "grpSp" });

    const codeRuns = buildCodeRunsSlice(
      line,
      splitIdx,
      ctx,
      sizePt,
      ctx.theme.codePalette.foreground,
    );
    const codeShape = rectShapeXml({
      id: codeSpId,
      name: `CodePart_${el.id}_${line.lineNumber}`,
      xIn: innerX,
      yIn: lineY,
      wIn: clampedCodeW,
      hIn: lineHIn,
      paragraphsXml:
        `<a:p><a:pPr algn="l" rtl="0"/>` +
        `${codeRuns}<a:endParaRPr lang="en-US" sz="${ptToHundredths(sizePt)}"/></a:p>`,
      anchor: "ctr",
    });

    const commentRunsList =
      line.comment.runs && line.comment.runs.length > 0
        ? line.comment.runs
        : segmentBidiRuns(stripIsolates(line.comment.text), "fa-IR");
    const commentRunsXml = commentRunsList
      .map((r) =>
        buildTextRunXml(r.text, {
          sizePt: Math.max(10, sizePt - 0.5),
          color: ctx.theme.codePalette.comment,
          lang: r.lang,
          latinFont: r.lang === "fa-IR" ? ctx.theme.typography.persianFont : ctx.codeFont,
          csFont: ctx.theme.typography.persianFont,
          italic: true,
        }),
      )
      .join("");
    const commentShape = rectShapeXml({
      id: commentSpId,
      name: `CommentBox_${el.id}_${line.lineNumber}`,
      xIn: commentX,
      yIn: lineY,
      wIn: commentW,
      hIn: lineHIn,
      paragraphsXml:
        `<a:p><a:pPr algn="l" rtl="1"/>` +
        `${commentRunsXml}<a:endParaRPr lang="fa-IR" sz="${ptToHundredths(Math.max(10, sizePt - 0.5))}"/></a:p>`,
      anchor: "ctr",
    });

    // Keep child offsets in slide coordinates by setting matching chOff/chExt on the group.
    const grpX = inToEmu(innerX);
    const grpY = inToEmu(lineY);
    const grpW = inToEmu(innerW);
    const grpH = inToEmu(lineHIn);
    parts.push(
      `<p:grpSp>` +
        `<p:nvGrpSpPr><p:cNvPr id="${grpId}" name="${escapeXml(`CodeCommentGroup_${el.id}_${line.lineNumber}`)}"/>` +
        `<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
        `<p:grpSpPr><a:xfrm><a:off x="${grpX}" y="${grpY}"/><a:ext cx="${grpW}" cy="${grpH}"/>` +
        `<a:chOff x="${grpX}" y="${grpY}"/><a:chExt cx="${grpW}" cy="${grpH}"/></a:xfrm></p:grpSpPr>` +
        `${codeShape}${commentShape}</p:grpSp>`,
    );
  }

  // P3-1a: native editable RTL Persian callout pills directly below the code card.
  if (el.callouts && el.callouts.length > 0) {
    let calloutY = box.rect.y + cardH + 0.12;
    const calloutH = 0.4;
    const calloutGap = 0.08;
    for (let cIdx = 0; cIdx < el.callouts.length; cIdx += 1) {
      const c = el.callouts[cIdx];
      if (!c) continue;
      const calloutSpId = ctx.allocShapeId();
      ctx.animationTargets.set(c.id, { spid: calloutSpId, kind: "sp" });
      const labelRuns = segmentBidiRuns(`خط ${c.line}: ${c.text}`, "fa-IR");
      const runsXml = labelRuns
        .map((r) =>
          buildTextRunXml(r.text, {
            sizePt: 13,
            color: ctx.theme.colors.ink,
            lang: r.lang,
            latinFont:
              r.lang === "fa-IR"
                ? ctx.theme.typography.persianFont
                : ctx.theme.typography.latinFont,
            csFont: ctx.theme.typography.persianFont,
          }),
        )
        .join("");
      parts.push(
        rectShapeXml({
          id: calloutSpId,
          name: `CodeCallout_${el.id}_${cIdx + 1}`,
          xIn: box.rect.x,
          yIn: calloutY,
          wIn: box.rect.w,
          hIn: calloutH,
          fill: ctx.theme.colors.surface,
          borderColor: ctx.theme.colors.primary,
          borderWidthPt: 1,
          rounded: true,
          anchor: "ctr",
          paragraphsXml:
            `<a:p><a:pPr algn="r" rtl="1"/>` +
            `${runsXml}<a:endParaRPr lang="fa-IR" sz="1300"/></a:p>`,
        }),
      );
      calloutY += calloutH + calloutGap;
    }
  }

  if (outerGroupId !== undefined) {
    const gx = inToEmu(box.rect.x);
    const gy = inToEmu(box.rect.y);
    const gw = inToEmu(Math.max(0.1, box.rect.w));
    const gh = inToEmu(Math.max(0.1, box.rect.h));
    return (
      `<p:grpSp>` +
      `<p:nvGrpSpPr><p:cNvPr id="${outerGroupId}" name="${escapeXml(shapeNameWithMorph(el, `CodeBlockGroup_${el.id}`))}"/>` +
      `<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
      `<p:grpSpPr><a:xfrm><a:off x="${gx}" y="${gy}"/><a:ext cx="${gw}" cy="${gh}"/>` +
      `<a:chOff x="${gx}" y="${gy}"/><a:chExt cx="${gw}" cy="${gh}"/></a:xfrm></p:grpSpPr>` +
      `${parts.join("")}</p:grpSp>`
    );
  }

  return parts.join("");
}

/**
 * Emit Shiki-colored (or plain) code runs up to `endCharIndex` of `line.raw`,
 * expanding `\t` consistently on the configured tab grid. Explicit code font is set on
 * `<a:latin>`, `<a:ea>`, AND `<a:cs>` so Windows PowerPoint matches offset math.
 */
function buildCodeRunsSlice(
  line: CodeElement["lines"][number],
  endCharIndex: number,
  ctx: SlideRenderContext,
  sizePt: number,
  defaultColor: string,
): string {
  const xmlParts: string[] = [];
  let rawCursor = 0;
  let tabCol = 0;

  const emitText = (slice: string, color: string, bold?: boolean, italic?: boolean): void => {
    let expanded = "";
    for (const ch of slice) {
      if (ch === "\t") {
        const spaces = ctx.tabSize - (tabCol % ctx.tabSize);
        expanded += " ".repeat(spaces);
        tabCol += spaces;
      } else {
        expanded += ch;
        tabCol += 1;
      }
    }
    if (expanded.length === 0) return;
    xmlParts.push(
      buildTextRunXml(expanded, {
        sizePt,
        color,
        lang: "en-US",
        latinFont: ctx.codeFont,
        csFont: ctx.codeFont,
        bold: Boolean(bold),
        italic: Boolean(italic),
      }),
    );
  };

  for (const tok of line.tokens) {
    if (rawCursor >= endCharIndex) break;
    const tokLen = tok.text.length;
    const take = Math.min(tokLen, endCharIndex - rawCursor);
    const slice = tok.text.slice(0, take);
    const color = tok.color ?? (tok.commentKind ? ctx.theme.codePalette.comment : defaultColor);
    emitText(slice, color, tok.bold, tok.italic);
    rawCursor += tokLen;
  }

  // Fallback if tokens were shorter than raw slice.
  if (rawCursor < endCharIndex) {
    emitText(line.raw.slice(rawCursor, endCharIndex), defaultColor);
  }
  return xmlParts.join("");
}

function renderTable(el: TableElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const id = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "graphicFrame" });
  const colCount = Math.max(1, el.headers.length, el.rows[0]?.length ?? 1);
  const totalW = inToEmu(Math.max(0.5, box.rect.w));
  const colW = Math.floor(totalW / colCount);
  const tableDir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const gridCols = Array.from(
    { length: colCount },
    (_, i) => `<a:gridCol w="${i === colCount - 1 ? totalW - colW * (colCount - 1) : colW}"/>`,
  ).join("");

  const borderHex = parseHexColor(ctx.theme.colors.border).rgb;
  const mkBorder = (tag: string): string =>
    `<a:${tag} w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:${tag}>`;

  let tableHasMath = false;
  const renderCell = (
    cell: TableCell,
    fillHex: string,
    inkHex: string,
    bold: boolean,
  ): { choice: string; fallback: string } => {
    const choiceParas: string[] = [];
    const fallbackParas: string[] = [];
    for (const p of cell.paragraphs) {
      const dir = resolveParaDir(p, tableDir);
      const algn = mapAlign(cell.align ?? p.align, dir);
      const endLang = dir === "rtl" ? "fa-IR" : "en-US";
      const runs = buildParagraphRunsXml(p, ctx, {
        sizePt: ctx.theme.typography.tableSizePt,
        color: inkHex,
        bold,
        location: el.location,
      });
      if (runs.hasMath) tableHasMath = true;
      const prefix = `<a:p><a:pPr algn="${algn}" rtl="${dir === "rtl" ? "1" : "0"}"/>`;
      const suffix = `<a:endParaRPr lang="${endLang}" sz="${ptToHundredths(ctx.theme.typography.tableSizePt)}"/></a:p>`;
      choiceParas.push(`${prefix}${runs.xml}${suffix}`);
      fallbackParas.push(`${prefix}${runs.fallbackXml}${suffix}`);
    }
    const tcPr =
      `<a:tcPr marL="91440" marR="91440" marT="54864" marB="54864" anchor="ctr">` +
      `${mkBorder("lnL")}${mkBorder("lnR")}${mkBorder("lnT")}${mkBorder("lnB")}` +
      `${solidFillXml(fillHex)}</a:tcPr>`;
    return {
      choice: `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${choiceParas.join("")}</a:txBody>${tcPr}</a:tc>`,
      fallback: `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${fallbackParas.join("")}</a:txBody>${tcPr}</a:tc>`,
    };
  };

  const choiceRows: string[] = [];
  const fallbackRows: string[] = [];
  const rowCount = (el.headers.length > 0 ? 1 : 0) + el.rows.length;
  const rowH = inToEmu(Math.max(0.35, box.rect.h / Math.max(1, rowCount)));

  if (el.headers.length > 0) {
    const rendered = Array.from({ length: colCount }, (_, i) => {
      const c = el.headers[i] ?? { paragraphs: [], isHeader: true };
      return renderCell(c, ctx.theme.colors.tableHeaderBg, ctx.theme.colors.tableHeaderInk, true);
    });
    choiceRows.push(`<a:tr h="${rowH}">${rendered.map((r) => r.choice).join("")}</a:tr>`);
    fallbackRows.push(`<a:tr h="${rowH}">${rendered.map((r) => r.fallback).join("")}</a:tr>`);
  }

  for (let r = 0; r < el.rows.length; r += 1) {
    const row = el.rows[r] ?? [];
    const fillHex = r % 2 === 1 ? ctx.theme.colors.tableStripeBg : ctx.theme.colors.surface;
    const rendered = Array.from({ length: colCount }, (_, i) => {
      const c = row[i] ?? { paragraphs: [] };
      return renderCell(c, fillHex, ctx.theme.colors.ink, false);
    });
    choiceRows.push(`<a:tr h="${rowH}">${rendered.map((x) => x.choice).join("")}</a:tr>`);
    fallbackRows.push(`<a:tr h="${rowH}">${rendered.map((x) => x.fallback).join("")}</a:tr>`);
  }

  const rtlAttr = tableDir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  const buildFrame = (frameId: number, frameName: string, rowsXml: string[]): string =>
    `<p:graphicFrame><p:nvGraphicFramePr>` +
    `<p:cNvPr id="${frameId}" name="${escapeXml(frameName)}"/>` +
    `<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/>` +
    `</p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="${inToEmu(box.rect.x)}" y="${inToEmu(box.rect.y)}"/>` +
    `<a:ext cx="${totalW}" cy="${inToEmu(Math.max(0.4, box.rect.h))}"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">` +
    `<a:tbl><a:tblPr${rtlAttr} firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>` +
    `${rowsXml.join("")}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;

  const choiceFrame = buildFrame(id, `Table_${el.id}`, choiceRows);
  if (!tableHasMath) {
    return choiceFrame;
  }
  const fallbackFrame = buildFrame(ctx.allocShapeId(), `TableFallback_${el.id}`, fallbackRows);
  return wrapAlternateContent(choiceFrame, fallbackFrame);
}

function renderImage(el: ImageElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const asset =
    (el.resolvedAssetId ? ctx.assetsById.get(el.resolvedAssetId) : undefined) ??
    ctx.assetsByPath.get(el.src);
  const ext = asset ? MIME_TO_EXT.get(asset.mimeType.toLowerCase()) : undefined;

  if (!asset?.bytes || !ext) {
    // Emit safe placeholder box instead of dangling image relationship.
    const id = ctx.allocShapeId();
    ctx.animationTargets.set(el.id, { spid: id, kind: "sp" });
    const label = el.alt || el.src;
    const runs = buildTextRunXml(`[Image: ${label}]`, {
      sizePt: ctx.theme.typography.captionSizePt,
      color: ctx.theme.colors.inkMuted,
      lang: "en-US",
      latinFont: ctx.theme.typography.latinFont,
      csFont: ctx.theme.typography.persianFont,
    });
    return rectShapeXml({
      id,
      name: `ImagePlaceholder_${el.id}`,
      xIn: box.rect.x,
      yIn: box.rect.y,
      wIn: box.rect.w,
      hIn: box.rect.h,
      fill: ctx.theme.colors.surfaceAlt,
      borderColor: ctx.theme.colors.border,
      borderWidthPt: 1,
      rounded: true,
      anchor: "ctr",
      paragraphsXml: `<a:p><a:pPr algn="ctr" rtl="0"/>${runs}<a:endParaRPr lang="en-US"/></a:p>`,
    });
  }

  const mediaIdx = ctx.mediaEntries.length + 1;
  const fileName = `image${mediaIdx}.${ext}`;
  ctx.mediaEntries.push({ ext, mimeType: asset.mimeType, fileName, bytes: asset.bytes });
  const rId = ctx.allocSlideRelId();
  ctx.slideRels.push(
    `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${fileName}"/>`,
  );

  let drawW = box.rect.w;
  let drawH = box.rect.h;
  let offsetX = box.rect.x;
  let offsetY = box.rect.y;
  let srcRectXml = "";

  if (el.fit === "cover") {
    // Center-crop with OOXML `<a:srcRect>` so full-bleed photos match CSS `object-fit: cover`.
    if (asset.widthPx && asset.heightPx && asset.heightPx > 0) {
      const srcRatio = asset.widthPx / asset.heightPx;
      const boxRatio = box.rect.w / Math.max(0.01, box.rect.h);
      if (srcRatio > boxRatio + 0.001) {
        const crop = Math.round(((1 - boxRatio / srcRatio) / 2) * 100_000);
        if (crop > 0) srcRectXml = `<a:srcRect l="${crop}" r="${crop}"/>`;
      } else if (srcRatio < boxRatio - 0.001) {
        const crop = Math.round(((1 - srcRatio / boxRatio) / 2) * 100_000);
        if (crop > 0) srcRectXml = `<a:srcRect t="${crop}" b="${crop}"/>`;
      }
    }
  } else {
    // Preserve aspect ratio ("contain") inside box.rect.
    if (asset.widthPx && asset.heightPx && asset.heightPx > 0) {
      const srcRatio = asset.widthPx / asset.heightPx;
      const boxRatio = box.rect.w / Math.max(0.01, box.rect.h);
      if (srcRatio > boxRatio) {
        drawH = box.rect.w / srcRatio;
      } else {
        drawW = box.rect.h * srcRatio;
      }
    }
    offsetX = box.rect.x + (box.rect.w - drawW) / 2;
    offsetY = box.rect.y + (box.rect.h - drawH) / 2;
  }

  const id = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "pic" });
  return (
    `<p:pic><p:nvPicPr>` +
    `<p:cNvPr id="${id}" name="${escapeXml(shapeNameWithMorph(el, `Image_${el.id}`))}" descr="${escapeXml(el.alt)}"/>` +
    `<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${rId}"/>${srcRectXml}<a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(offsetX)}" y="${inToEmu(offsetY)}"/>` +
    `<a:ext cx="${inToEmu(drawW)}" cy="${inToEmu(drawH)}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}

function renderShape(el: ShapeElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const id = ctx.allocShapeId();
  ctx.animationTargets.set(el.id, { spid: id, kind: "sp" });
  if (el.shape === "divider" || el.shape === "line") {
    return rectShapeXml({
      id,
      name: shapeNameWithMorph(el, `Divider_${el.id}`),
      xIn: box.rect.x,
      yIn: box.rect.y + box.rect.h / 2 - 0.015,
      wIn: box.rect.w,
      hIn: 0.03,
      fill: el.fill ?? ctx.theme.colors.border,
      ...(el.fillOpacity !== undefined ? { fillOpacity: el.fillOpacity } : {}),
      paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
    });
  }
  const geom =
    el.shape === "ellipse" ? "ellipse" : el.shape === "rounded-rect" ? "roundRect" : "rect";
  return rectShapeXml({
    id,
    name: shapeNameWithMorph(el, `Shape_${el.id}`),
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
    fill: el.fill ?? ctx.theme.colors.surface,
    ...(el.fillOpacity !== undefined ? { fillOpacity: el.fillOpacity } : {}),
    ...(el.stroke ? { borderColor: el.stroke } : {}),
    ...(el.strokeWidthPt !== undefined ? { borderWidthPt: el.strokeWidthPt } : {}),
    geom,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
  });
}

function resolveLogoAsset(
  deck: DeckIR,
  assetsById: ReadonlyMap<string, ResolvedAsset>,
  assetsByPath: ReadonlyMap<string, ResolvedAsset>,
): ResolvedAsset | undefined {
  const logoPath = deck.metadata.logo?.trim();
  if (!logoPath) return undefined;
  const asset = assetsById.get("deck-logo") ?? assetsByPath.get(logoPath);
  if (!asset?.bytes) return undefined;
  const ext = MIME_TO_EXT.get(asset.mimeType);
  if (!ext) return undefined;
  return asset;
}

function buildTemplateParagraphXml(
  template: string,
  deck: DeckIR,
  sizePt: number,
  color: string,
  dir: ResolvedDirection,
  algn: "l" | "r" | "ctr",
  nextFieldId: () => string,
): string {
  const baseLang = dir === "rtl" ? "fa-IR" : "en-US";
  const rtlAttr = dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  // Split around `{{slide}}` before expanding other variables so PPTX emits a native slidenum field.
  const sentinel = "\uE000SLIDENUM\uE001";
  const withSentinel = template.replaceAll("{{slide}}", sentinel);
  const expandedTemplate = expandTemplateVars(withSentinel, {
    ...(deck.metadata.title !== undefined ? { title: deck.metadata.title } : {}),
    ...(deck.metadata.subtitle !== undefined ? { subtitle: deck.metadata.subtitle } : {}),
    ...(deck.metadata.author !== undefined ? { author: deck.metadata.author } : {}),
    ...(deck.metadata.date !== undefined ? { date: deck.metadata.date } : {}),
    slide: 0,
    total: deck.slides.length,
  });
  const segments = expandedTemplate.split(sentinel);
  const parts: string[] = [];
  for (let s = 0; s < segments.length; s += 1) {
    const seg = segments[s] ?? "";
    if (seg.length > 0) {
      const runs = segmentBidiRuns(stripIsolates(seg), baseLang);
      for (const run of runs) {
        parts.push(
          buildTextRunXml(run.text, {
            sizePt,
            color,
            lang: run.lang,
            latinFont:
              run.lang === "fa-IR"
                ? deck.theme.typography.persianFont
                : deck.theme.typography.latinFont,
            csFont: deck.theme.typography.persianFont,
          }),
        );
      }
    }
    if (s + 1 < segments.length) {
      const sz = ptToHundredths(sizePt);
      const font = escapeXml(deck.theme.typography.persianFont);
      parts.push(
        `<a:fld id="${nextFieldId()}" type="slidenum">` +
          `<a:rPr lang="${baseLang}" sz="${sz}" dirty="0">` +
          `${solidFillXml(color)}` +
          `<a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/>` +
          `</a:rPr><a:t>‹#›</a:t></a:fld>`,
      );
    }
  }
  return `<a:p><a:pPr algn="${algn}"${rtlAttr}/>${parts.join("")}<a:endParaRPr lang="${baseLang}"/></a:p>`;
}

function buildLogoPicXml(
  id: number,
  relId: string,
  asset: ResolvedAsset,
  xIn: number,
  yIn: number,
  boxWIn: number,
  boxHIn: number,
): string {
  const natW = asset.widthPx ?? boxWIn;
  const natH = asset.heightPx ?? boxHIn;
  const aspect = natW / natH;
  let wIn = boxWIn;
  let hIn = boxHIn;
  if (aspect > boxWIn / boxHIn) {
    hIn = boxWIn / aspect;
  } else {
    wIn = boxHIn * aspect;
  }
  const dy = (boxHIn - hIn) / 2;
  return (
    `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="DeckLogo"/>` +
    `<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(xIn)}" y="${inToEmu(yIn + dy)}"/>` +
    `<a:ext cx="${inToEmu(wIn)}" cy="${inToEmu(hIn)}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}

function buildChromeShapesXml(
  deck: DeckIR,
  chrome: SlideChrome,
  logoAsset: ResolvedAsset | undefined,
  logoRelId: string | undefined,
  allocId: () => number,
  nextFieldId: () => string,
): string[] {
  const { theme } = deck;
  const { widthIn, heightIn } = theme.slideSize;
  const { marginLeftIn, marginRightIn } = theme.spacing;
  const dir = deck.metadata.dir;
  const isRtl = dir === "rtl";
  const shapes: string[] = [];

  const logoBoxW = 1.1;
  const logoBoxH = 0.36;
  const logoGap = logoAsset && chrome.logo && logoRelId ? logoBoxW + 0.16 : 0;

  if (chrome.logo && logoAsset && logoRelId) {
    const logoX = isRtl ? marginLeftIn : widthIn - marginRightIn - logoBoxW;
    shapes.push(buildLogoPicXml(allocId(), logoRelId, logoAsset, logoX, 0.13, logoBoxW, logoBoxH));
  }

  const headerText = deck.metadata.header?.trim();
  const chromeInk = chrome.onDark ? "#FAF7F2" : theme.colors.inkMuted;
  const ruleColor = chrome.onDark ? "#FFFFFF" : theme.colors.border;
  const ruleOpacity = chrome.onDark ? 0.28 : undefined;
  if (chrome.header && headerText) {
    const hX = isRtl ? marginLeftIn + logoGap : marginLeftIn;
    const hW = Math.max(1, widthIn - marginLeftIn - marginRightIn - logoGap);
    shapes.push(
      rectShapeXml({
        id: allocId(),
        name: "DeckHeader",
        xIn: hX,
        yIn: 0.14,
        wIn: hW,
        hIn: 0.34,
        anchor: "ctr",
        paragraphsXml: buildTemplateParagraphXml(
          headerText,
          deck,
          10,
          chromeInk,
          dir,
          isRtl ? "r" : "l",
          nextFieldId,
        ),
      }),
    );
  }

  const footerText = deck.metadata.footer?.trim();
  if (chrome.footer && footerText) {
    const footerY = heightIn - 0.54;
    shapes.push(
      rectShapeXml({
        id: allocId(),
        name: "FooterRule",
        xIn: marginLeftIn,
        yIn: footerY - 0.04,
        wIn: Math.max(1, widthIn - marginLeftIn - marginRightIn),
        hIn: 0.012,
        fill: ruleColor,
        ...(ruleOpacity !== undefined ? { fillOpacity: ruleOpacity } : {}),
        paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
      }),
    );
    shapes.push(
      rectShapeXml({
        id: allocId(),
        name: "DeckFooter",
        xIn: marginLeftIn,
        yIn: footerY,
        wIn: Math.max(1, widthIn - marginLeftIn - marginRightIn),
        hIn: 0.34,
        anchor: "ctr",
        paragraphsXml: buildTemplateParagraphXml(
          footerText,
          deck,
          10,
          chromeInk,
          dir,
          isRtl ? "r" : "l",
          nextFieldId,
        ),
      }),
    );
  }

  return shapes;
}

function renderChart(el: ChartElement, box: LayoutBox, ctx: SlideRenderContext): string {
  const chartIdx = ctx.chartEntries.length + 1;
  const entry = buildChartPartEntry(chartIdx, el, ctx.theme, ctx.slideDir);
  ctx.chartEntries.push(entry);
  ctx.chartOverrides.push(
    `<Override PartName="/ppt/charts/${entry.fileName}" ContentType="${CHART_CONTENT_TYPE}"/>`,
  );
  const relId = ctx.allocSlideRelId();
  ctx.slideRels.push(
    `<Relationship Id="${relId}" Type="${CHART_REL_TYPE}" Target="../charts/${entry.fileName}"/>`,
  );
  const shapeId = ctx.allocShapeId();
  return chartGraphicFrameXml({
    shapeId,
    name: `Chart_${chartIdx}`,
    relId,
    xIn: box.rect.x,
    yIn: box.rect.y,
    wIn: box.rect.w,
    hIn: box.rect.h,
  });
}

function renderMemory(el: MemoryElement, box: LayoutBox, ctx: SlideRenderContext): string {
  return renderMemoryShapes(el, box.rect, {
    theme: ctx.theme,
    slideDir: ctx.slideDir,
    allocShapeId: () => ctx.allocShapeId(),
    registerAnimationTarget: (elementId, spid) => {
      ctx.animationTargets.set(elementId, { spid, kind: "sp" });
    },
  });
}

function renderQr(el: QrElement, box: LayoutBox, ctx: SlideRenderContext): string {
  return renderQrShapes(el, box.rect, {
    theme: ctx.theme,
    slideDir: ctx.slideDir,
    allocShapeId: () => ctx.allocShapeId(),
    registerAnimationTarget: (elementId, spid) => {
      ctx.animationTargets.set(elementId, { spid, kind: "sp" });
    },
  });
}

function renderAlgorithm(el: AlgorithmElement, box: LayoutBox, ctx: SlideRenderContext): string {
  return renderAlgorithmShapes(el, box.rect, {
    theme: ctx.theme,
    slideDir: ctx.slideDir,
    allocShapeId: () => ctx.allocShapeId(),
    registerAnimationTarget: (elementId, spid) => {
      ctx.animationTargets.set(elementId, { spid, kind: "grpSp" });
    },
  });
}

function renderDiagram(el: DiagramElement, box: LayoutBox, ctx: SlideRenderContext): string {
  return renderDiagramShapes(el, box.rect, {
    theme: ctx.theme,
    slideDir: ctx.slideDir,
    allocShapeId: () => ctx.allocShapeId(),
    registerAnimationTarget: (elementId, spid) => {
      ctx.animationTargets.set(elementId, { spid, kind: "sp" });
    },
  });
}

function renderBoxElement(box: LayoutBox, ctx: SlideRenderContext): string {
  const el = box.element;
  switch (el.kind) {
    case "heading":
      return renderHeading(el, box, ctx);
    case "text":
      return renderText(el, box, ctx);
    case "list":
      return renderList(el, box, ctx);
    case "code":
      return renderCode(el, box, ctx);
    case "math":
      return renderMathBlock(el, box, ctx);
    case "table":
      return renderTable(el, box, ctx);
    case "chart":
      return renderChart(el, box, ctx);
    case "memory":
      return renderMemory(el, box, ctx);
    case "algorithm":
      return renderAlgorithm(el, box, ctx);
    case "qr":
      return renderQr(el, box, ctx);
    case "diagram":
      return renderDiagram(el, box, ctx);
    case "image":
      return renderImage(el, box, ctx);
    case "shape":
      return renderShape(el, box, ctx);
  }
}

function buildSlideXml(
  slide: SlideIR,
  ctx: SlideRenderContext,
  accentBarHex: string,
  extraShapes: readonly string[] = [],
  progressOverlayXml = "",
): string {
  const accentBarXml = rectShapeXml({
    id: ctx.allocShapeId(),
    name: "AccentBar",
    xIn: 0,
    yIn: 0,
    wIn: ctx.theme.slideSize.widthIn,
    hIn: 0.09,
    fill: accentBarHex,
    paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
  });

  const shapes: string[] = [];
  if (slide.layout === "full-bleed") {
    // Keep full-bleed background/scrim behind AccentBar and any onDark chrome on top of the scrim.
    const sorted = [...slide.boxes].sort((a, b) => a.zIndex - b.zIndex);
    for (const box of sorted) {
      if (box.zIndex < 5) {
        shapes.push(renderBoxElement(box, ctx));
      }
    }
    shapes.push(accentBarXml);
    for (const box of sorted) {
      if (box.zIndex >= 5) {
        shapes.push(renderBoxElement(box, ctx));
      }
    }
    shapes.push(...extraShapes);
  } else {
    shapes.push(...extraShapes);
    shapes.push(accentBarXml);
    for (const box of slide.boxes) {
      shapes.push(renderBoxElement(box, ctx));
    }
  }

  if (progressOverlayXml) {
    shapes.push(progressOverlayXml);
  }

  const transitionXml = buildTransitionXml(slide.transition);
  const { timingXml } = buildSlideTimingXml(slide.animations, ctx.animationTargets);

  return (
    `${XML_HEADER}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
    `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" ` +
    `xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
    `<p:cSld><p:bg><p:bgPr>${solidFillXml(ctx.theme.colors.background)}<a:effectLst/></p:bgPr></p:bg>` +
    `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/>` +
    `<a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
    `${shapes.join("")}</p:spTree></p:cSld>` +
    `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${transitionXml}${timingXml}</p:sld>`
  );
}

function buildNotesSlideXml(notes: string, theme: ThemeTokens): string {
  const runs = segmentBidiRuns(stripIsolates(notes), "fa-IR")
    .map((r) =>
      buildTextRunXml(r.text, {
        sizePt: 12,
        color: theme.colors.ink,
        lang: r.lang,
        latinFont: r.lang === "fa-IR" ? theme.typography.persianFont : theme.typography.latinFont,
        csFont: theme.typography.persianFont,
      }),
    )
    .join("");
  return (
    `${XML_HEADER}<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
    `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
    `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/>` +
    `<a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="NotesText"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>` +
    `<p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>` +
    `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="r" rtl="1"/>${runs}` +
    `<a:endParaRPr lang="fa-IR"/></a:p></p:txBody></p:sp></p:spTree></p:cSld>` +
    `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`
  );
}

function buildThemeXml(theme: ThemeTokens): string {
  const c = theme.colors;
  const font = escapeXml(theme.typography.persianFont);
  const rgb = (hex: string): string => parseHexColor(hex).rgb;
  return (
    `${XML_HEADER}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escapeXml(theme.name)}">` +
    `<a:themeElements><a:clrScheme name="${escapeXml(theme.name)}">` +
    `<a:dk1><a:srgbClr val="${rgb(c.ink)}"/></a:dk1><a:lt1><a:srgbClr val="${rgb(c.background)}"/></a:lt1>` +
    `<a:dk2><a:srgbClr val="${rgb(c.codeBackground)}"/></a:dk2><a:lt2><a:srgbClr val="${rgb(c.surface)}"/></a:lt2>` +
    `<a:accent1><a:srgbClr val="${rgb(c.primary)}"/></a:accent1><a:accent2><a:srgbClr val="${rgb(c.secondary)}"/></a:accent2>` +
    `<a:accent3><a:srgbClr val="${rgb(c.accent)}"/></a:accent3><a:accent4><a:srgbClr val="${rgb(c.primary)}"/></a:accent4>` +
    `<a:accent5><a:srgbClr val="${rgb(c.secondary)}"/></a:accent5><a:accent6><a:srgbClr val="${rgb(c.accent)}"/></a:accent6>` +
    `<a:hlink><a:srgbClr val="${rgb(theme.mode === "dark" ? "#A78BFA" : c.primary)}"/></a:hlink><a:folHlink><a:srgbClr val="${rgb(c.secondary)}"/></a:folHlink>` +
    `</a:clrScheme><a:fontScheme name="${escapeXml(theme.name)}">` +
    `<a:majorFont><a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/></a:majorFont>` +
    `<a:minorFont><a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/></a:minorFont>` +
    `</a:fontScheme><a:fmtScheme name="${escapeXml(theme.name)}">` +
    `<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>` +
    `<a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>` +
    `<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>` +
    `<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>` +
    `</a:fmtScheme></a:themeElements><a:objectDefaults/></a:theme>`
  );
}

/**
 * Compile a `DeckIR` into a deterministic, editable OOXML `.pptx` byte array
 * using Approach B (`fflate`, ADR-0001) and ADR-0002 BiDi rules.
 * Browser-safe: zero `node:` imports.
 */
export function renderPptx(deck: DeckIR, options: RenderPptxOptions = {}): Uint8Array {
  return renderPptxWithDiagnostics(deck, options).bytes;
}

/**
 * Same as `renderPptx`, but also returns structured diagnostics collected during
 * serialization (e.g. `NEG-MATH-001` for unsupported or invalid LaTeX formulas).
 */
export function renderPptxWithDiagnostics(
  deck: DeckIR,
  options: RenderPptxOptions = {},
): RenderPptxResult {
  const { theme } = deck;
  const diagnostics: Diagnostic[] = [];
  const codeFont = options.codeFont ?? theme.typography.codeFont ?? DEFAULT_CODE_FONT;
  const codeAdvanceRatio =
    options.codeFontAdvanceRatio ??
    theme.typography.codeFontAdvanceRatio ??
    DEFAULT_CODE_ADVANCE_RATIO;
  const codePersianAdvanceRatio = options.codePersianAdvanceRatio ?? codeAdvanceRatio;
  const tabSize = options.tabSize ?? 4;

  const assetsById = new Map<string, ResolvedAsset>();
  const assetsByPath = new Map<string, ResolvedAsset>();
  for (const asset of deck.assets) {
    assetsById.set(asset.id, asset);
    assetsByPath.set(asset.sourcePath, asset);
  }

  const files: Record<string, Uint8Array> = {};
  const addXml = (path: string, xml: string): void => {
    files[path] = strToU8(xml);
  };

  const mediaEntries: MediaEntry[] = [];
  const chartEntries: ChartPartEntry[] = [];
  const chartOverrides: string[] = [];
  const slideOverrides: string[] = [];
  const notesOverrides: string[] = [];
  const presRels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
  ];
  const sldIdEntries: string[] = [];

  const deckHasChrome = hasAnyDeckChrome(deck.metadata);
  const fullChrome: SlideChrome = {
    header: Boolean(deck.metadata.header?.trim()),
    footer: Boolean(deck.metadata.footer?.trim()),
    logo: Boolean(deck.metadata.logo?.trim()),
    progress: deck.metadata.progressBar === true,
  };
  const rasterLogoAsset = resolveLogoAsset(deck, assetsById, assetsByPath);
  let logoMediaEntry: MediaEntry | undefined;
  const ensureLogoMedia = (): MediaEntry | undefined => {
    if (!rasterLogoAsset?.bytes) return undefined;
    if (!logoMediaEntry) {
      const ext = MIME_TO_EXT.get(rasterLogoAsset.mimeType) ?? "png";
      logoMediaEntry = {
        ext,
        mimeType: rasterLogoAsset.mimeType,
        fileName: `media${mediaEntries.length + 1}.${ext}`,
        bytes: rasterLogoAsset.bytes,
      };
      mediaEntries.push(logoMediaEntry);
    }
    return logoMediaEntry;
  };
  let nextFieldNum = 1;
  const nextFieldId = (): string => {
    const id = `{4B6E1C00-0000-4000-8000-${String(nextFieldNum).padStart(12, "0")}}`;
    nextFieldNum += 1;
    return id;
  };
  const useContentLayoutFor = (slide: SlideIR): boolean => {
    const chrome = slide.chrome;
    if (!deckHasChrome || !chrome || slide.layout === "full-bleed") return false;
    return (
      chrome.header === fullChrome.header &&
      chrome.footer === fullChrome.footer &&
      chrome.logo === fullChrome.logo &&
      chrome.progress === fullChrome.progress &&
      (chrome.header || chrome.footer || chrome.logo || chrome.progress)
    );
  };
  const needsContentLayout = deckHasChrome && deck.slides.some((s) => useContentLayoutFor(s));

  let nextNotesIdx = 1;
  const accentPalette = [theme.colors.primary, theme.colors.secondary, theme.colors.accent];
  const totalSlides = Math.max(1, deck.slides.length);

  for (let i = 0; i < deck.slides.length; i += 1) {
    const slide = deck.slides[i];
    if (!slide) continue;
    const slideNum = i + 1;
    const slideRid = `rId${i + 2}`;
    presRels.push(
      `<Relationship Id="${slideRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${slideNum}.xml"/>`,
    );
    sldIdEntries.push(`<p:sldId id="${256 + i}" r:id="${slideRid}"/>`);
    slideOverrides.push(
      `<Override PartName="/ppt/slides/slide${slideNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    );

    const onContentLayout = useContentLayoutFor(slide);
    const layoutTarget = onContentLayout
      ? "../slideLayouts/slideLayout2.xml"
      : "../slideLayouts/slideLayout1.xml";

    const ctx: SlideRenderContext = {
      theme,
      slideDir: slide.dir,
      totalSlides: deck.slides.length,
      codeFont,
      codeAdvanceRatio,
      codePersianAdvanceRatio,
      tabSize,
      assetsById,
      assetsByPath,
      mediaEntries,
      chartEntries,
      chartOverrides,
      slideRels: [
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="${layoutTarget}"/>`,
      ],
      slideLinkRelIds: new Map<number, string>(),
      animatedTargets: new Set(slide.animations.map((a) => a.targetId)),
      animationTargets: new Map<string, ResolvedAnimationTarget>(),
      diagnostics,
      ...(options.onDiagnostic ? { onDiagnostic: options.onDiagnostic } : {}),
      nextShapeId: 2,
      nextSlideRelId: 2,
      allocShapeId() {
        const id = this.nextShapeId;
        this.nextShapeId += 1;
        return id;
      },
      allocSlideRelId() {
        const id = `rId${this.nextSlideRelId}`;
        this.nextSlideRelId += 1;
        return id;
      },
    };

    const extraShapes: string[] = [];
    if (
      !onContentLayout &&
      slide.chrome &&
      (slide.chrome.header || slide.chrome.footer || slide.chrome.logo)
    ) {
      let slideLogoRelId: string | undefined;
      if (slide.chrome.logo) {
        const entry = ensureLogoMedia();
        if (entry) {
          slideLogoRelId = ctx.allocSlideRelId();
          ctx.slideRels.push(
            `<Relationship Id="${slideLogoRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${entry.fileName}"/>`,
          );
        }
      }
      extraShapes.push(
        ...buildChromeShapesXml(
          deck,
          slide.chrome,
          rasterLogoAsset,
          slideLogoRelId,
          () => ctx.allocShapeId(),
          nextFieldId,
        ),
      );
    }

    let progressOverlayXml = "";
    if (slide.chrome?.progress) {
      const progressRatio = (i + 1) / totalSlides;
      const barW = theme.slideSize.widthIn * progressRatio;
      const barY = theme.slideSize.heightIn - CHROME_PROGRESS_HEIGHT_IN;
      const barX = slide.dir === "rtl" ? theme.slideSize.widthIn - barW : 0;
      if (!onContentLayout) {
        extraShapes.push(
          rectShapeXml({
            id: ctx.allocShapeId(),
            name: "ProgressTrack",
            xIn: 0,
            yIn: barY,
            wIn: theme.slideSize.widthIn,
            hIn: CHROME_PROGRESS_HEIGHT_IN,
            fill: slide.chrome.onDark ? "#FFFFFF" : theme.colors.border,
            ...(slide.chrome.onDark ? { fillOpacity: 0.25 } : {}),
            paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
          }),
        );
      }
      progressOverlayXml = rectShapeXml({
        id: ctx.allocShapeId(),
        name: "ProgressBarFill",
        xIn: barX,
        yIn: barY,
        wIn: barW,
        hIn: CHROME_PROGRESS_HEIGHT_IN,
        fill: slide.chrome.onDark ? "#A78BFA" : theme.colors.primary,
        paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
      });
    }

    const accent = accentPalette[i % accentPalette.length] ?? theme.colors.primary;
    addXml(
      `ppt/slides/slide${slideNum}.xml`,
      buildSlideXml(slide, ctx, accent, extraShapes, progressOverlayXml),
    );

    if (slide.notes && slide.notes.trim().length > 0) {
      const notesNum = nextNotesIdx;
      nextNotesIdx += 1;
      const notesRid = ctx.allocSlideRelId();
      ctx.slideRels.push(
        `<Relationship Id="${notesRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${notesNum}.xml"/>`,
      );
      notesOverrides.push(
        `<Override PartName="/ppt/notesSlides/notesSlide${notesNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`,
      );
      addXml(`ppt/notesSlides/notesSlide${notesNum}.xml`, buildNotesSlideXml(slide.notes, theme));
      addXml(
        `ppt/notesSlides/_rels/notesSlide${notesNum}.xml.rels`,
        `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${slideNum}.xml"/>` +
          `</Relationships>`,
      );
    }

    addXml(
      `ppt/slides/_rels/slide${slideNum}.xml.rels`,
      `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `${ctx.slideRels.join("")}</Relationships>`,
    );
  }

  // Build Slide Layout 2 (Content with Chrome) only when configured, keeping lean decks byte-identical.
  const layout2Rels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>',
  ];
  let layout2ShapesXml = "";
  if (needsContentLayout) {
    let layoutShapeId = 2;
    const allocLayoutId = (): number => {
      const id = layoutShapeId;
      layoutShapeId += 1;
      return id;
    };
    let layoutLogoRelId: string | undefined;
    if (fullChrome.logo) {
      const entry = ensureLogoMedia();
      if (entry) {
        layoutLogoRelId = "rId2";
        layout2Rels.push(
          `<Relationship Id="${layoutLogoRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${entry.fileName}"/>`,
        );
      }
    }
    const shapes = buildChromeShapesXml(
      deck,
      fullChrome,
      rasterLogoAsset,
      layoutLogoRelId,
      allocLayoutId,
      nextFieldId,
    );
    if (fullChrome.progress) {
      shapes.push(
        rectShapeXml({
          id: allocLayoutId(),
          name: "ProgressTrack",
          xIn: 0,
          yIn: theme.slideSize.heightIn - CHROME_PROGRESS_HEIGHT_IN,
          wIn: theme.slideSize.widthIn,
          hIn: CHROME_PROGRESS_HEIGHT_IN,
          fill: theme.colors.border,
          paragraphsXml: "<a:p><a:endParaRPr/></a:p>",
        }),
      );
    }
    layout2ShapesXml = shapes.join("");
  }

  // Register media files and Content_Types defaults.
  const mediaDefaults = new Map<string, string>();
  for (const media of mediaEntries) {
    files[`ppt/media/${media.fileName}`] = media.bytes;
    mediaDefaults.set(media.ext, media.mimeType);
  }
  for (const chart of chartEntries) {
    addXml(`ppt/charts/${chart.fileName}`, chart.xml);
    addXml(
      `ppt/charts/_rels/${chart.fileName}.rels`,
      `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${PACKAGE_REL_TYPE}" Target="../embeddings/${chart.xlsxFileName}"/>` +
        `</Relationships>`,
    );
    files[`ppt/embeddings/${chart.xlsxFileName}`] = chart.xlsxBytes;
    mediaDefaults.set("xlsx", XLSX_CONTENT_TYPE);
  }

  const basePresRid = deck.slides.length + 2;
  presRels.push(
    `<Relationship Id="rId${basePresRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>`,
    `<Relationship Id="rId${basePresRid + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>`,
    `<Relationship Id="rId${basePresRid + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`,
    `<Relationship Id="rId${basePresRid + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>`,
  );

  const mediaDefaultsXml = [...mediaDefaults.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ext, mime]) => `<Default Extension="${ext}" ContentType="${mime}"/>`)
    .join("");
  const layout2Override = needsContentLayout
    ? `<Override PartName="/ppt/slideLayouts/slideLayout2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>`
    : "";

  addXml(
    "[Content_Types].xml",
    `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>${mediaDefaultsXml}` +
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      `${layout2Override}` +
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      `<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>` +
      `<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>` +
      `<Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>` +
      `${slideOverrides.join("")}${notesOverrides.join("")}${chartOverrides.join("")}</Types>`,
  );

  addXml(
    "_rels/.rels",
    `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>` +
      `</Relationships>`,
  );

  const widthEmu = inToEmu(theme.slideSize.widthIn);
  const heightEmu = inToEmu(theme.slideSize.heightIn);
  const rtlAttr = deck.metadata.dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  const defLang = deck.metadata.dir === "rtl" ? "fa-IR" : "en-US";

  addXml(
    "ppt/presentation.xml",
    `${XML_HEADER}<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
      `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"${rtlAttr}>` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${sldIdEntries.join("")}</p:sldIdLst>` +
      `<p:sldSz cx="${widthEmu}" cy="${heightEmu}"/><p:notesSz cx="${heightEmu}" cy="${widthEmu}"/>` +
      `<p:defaultTextStyle><a:defPPr><a:defRPr lang="${defLang}"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
  );

  addXml(
    "ppt/_rels/presentation.xml.rels",
    `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `${presRels.join("")}</Relationships>`,
  );
  addXml(
    "ppt/presProps.xml",
    `${XML_HEADER}<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`,
  );
  addXml(
    "ppt/viewProps.xml",
    `${XML_HEADER}<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:cSldViewPr></p:slideViewPr></p:viewPr>`,
  );
  addXml(
    "ppt/tableStyles.xml",
    `${XML_HEADER}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`,
  );
  addXml("ppt/theme/theme1.xml", buildThemeXml(theme));
  const masterLayoutIds = needsContentLayout
    ? '<p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId3"/>'
    : '<p:sldLayoutId id="2147483649" r:id="rId1"/>';
  const masterLayoutRel2 = needsContentLayout
    ? '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout2.xml"/>'
    : "";

  addXml(
    "ppt/slideMasters/slideMaster1.xml",
    `${XML_HEADER}<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${masterLayoutIds}</p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  addXml(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>${masterLayoutRel2}</Relationships>`,
  );
  addXml(
    "ppt/slideLayouts/slideLayout1.xml",
    `${XML_HEADER}<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  );
  addXml(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
  );
  if (needsContentLayout) {
    addXml(
      "ppt/slideLayouts/slideLayout2.xml",
      `${XML_HEADER}<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="obj" preserve="1"><p:cSld name="Content with Chrome"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${layout2ShapesXml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    );
    addXml(
      "ppt/slideLayouts/_rels/slideLayout2.xml.rels",
      `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${layout2Rels.join("")}</Relationships>`,
    );
  }

  // Sort keys strictly for deterministic ZIP bytes across runs and platforms.
  const ordered: Record<string, Uint8Array> = {};
  for (const key of Object.keys(files).sort()) {
    const val = files[key];
    if (val) {
      ordered[key] = val;
    }
  }
  return {
    bytes: zipSync(ordered, { level: 6, mtime: fixedZipDate() }),
    diagnostics,
  };
}
