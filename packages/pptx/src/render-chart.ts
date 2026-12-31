import type { ChartElement, ResolvedDirection, ThemeTokens } from "@negar/core";
import { buildChartWorkbookXlsx, excelColumnLetter } from "./chart-xlsx.ts";
import { escapeXml, inToEmu, ptToHundredths, XML_HEADER } from "./xml.ts";

export interface ChartPartEntry {
  readonly fileName: string;
  readonly xml: string;
  readonly xlsxFileName: string;
  readonly xlsxBytes: Uint8Array;
}

const CHART_NS = "http://schemas.openxmlformats.org/drawingml/2006/chart";
const DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CHART_REL_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart";
const CHART_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.drawingml.chart+xml";

export { CHART_CONTENT_TYPE, CHART_REL_TYPE };

function stripHash(hex: string): string {
  return hex.replace(/^#/, "").toUpperCase();
}

export function chartPalette(theme: ThemeTokens): string[] {
  const c = theme.colors;
  return [
    stripHash(c.primary),
    stripHash(c.secondary),
    stripHash(c.accent),
    "0EA5E9",
    "EC4899",
    "10B981",
    "F97316",
    "6366F1",
  ];
}

function buildTextPropsXml(
  fontFamily: string,
  sizePt: number,
  colorHex: string,
  bold: boolean,
  dir: ResolvedDirection,
): string {
  const sz = ptToHundredths(sizePt);
  const b = bold ? ' b="1"' : "";
  const lang = dir === "rtl" ? "fa-IR" : "en-US";
  const alt = dir === "rtl" ? "en-US" : "fa-IR";
  const rtlAttr = dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  return (
    `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr${rtlAttr}>` +
    `<a:defRPr lang="${lang}" altLang="${alt}" sz="${sz}"${b}>` +
    `<a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
    `<a:latin typeface="${escapeXml(fontFamily)}"/>` +
    `<a:ea typeface="${escapeXml(fontFamily)}"/>` +
    `<a:cs typeface="${escapeXml(fontFamily)}"/>` +
    `</a:defRPr></a:pPr><a:endParaRPr lang="${lang}"/></a:p></c:txPr>`
  );
}

function buildRichTitleXml(
  title: string,
  fontFamily: string,
  colorHex: string,
  dir: ResolvedDirection,
): string {
  const lang = dir === "rtl" ? "fa-IR" : "en-US";
  const alt = dir === "rtl" ? "en-US" : "fa-IR";
  const rtlAttr = dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  return (
    `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p>` +
    `<a:pPr algn="ctr"${rtlAttr}/>` +
    `<a:r><a:rPr lang="${lang}" altLang="${alt}" sz="1400" b="1" dirty="0">` +
    `<a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
    `<a:latin typeface="${escapeXml(fontFamily)}"/>` +
    `<a:ea typeface="${escapeXml(fontFamily)}"/>` +
    `<a:cs typeface="${escapeXml(fontFamily)}"/>` +
    `</a:rPr><a:t>${escapeXml(title)}</a:t></a:r>` +
    `<a:endParaRPr lang="${lang}"/></a:p></c:rich></c:tx>` +
    `<c:overlay val="0"/></c:title>`
  );
}

function buildStrRefXml(formula: string, values: readonly string[]): string {
  const pts = values
    .map((v, idx) => `<c:pt idx="${idx}"><c:v>${escapeXml(v)}</c:v></c:pt>`)
    .join("");
  return `<c:strRef><c:f>${escapeXml(formula)}</c:f><c:strCache><c:ptCount val="${values.length}"/>${pts}</c:strCache></c:strRef>`;
}

function buildNumRefXml(formula: string, values: readonly number[]): string {
  const pts = values.map((v, idx) => `<c:pt idx="${idx}"><c:v>${v}</c:v></c:pt>`).join("");
  return `<c:numRef><c:f>${escapeXml(formula)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${pts}</c:numCache></c:numRef>`;
}

/**
 * Emit a complete OOXML `<c:chartSpace>` XML part linked to an embedded `.xlsx` workbook
 * (`<c:strRef>`/`<c:numRef>` + cached values + `<c:externalData r:id="rId1"/>`) so PowerPoint
 * renders immediately AND supports "Edit Data".
 */
export function buildChartXml(
  chart: ChartElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
): string {
  const palette = chartPalette(theme);
  const textHex = stripHash(theme.colors.ink);
  const mutedHex = stripHash(theme.colors.inkMuted);
  const gridHex = stripHash(theme.colors.border);
  const bgHex = stripHash(theme.colors.surface);
  const fontFamily = slideDir === "rtl" ? theme.typography.persianFont : theme.typography.latinFont;

  const titleXml = chart.title ? buildRichTitleXml(chart.title, fontFamily, textHex, slideDir) : "";
  const autoTitleDeleted = `<c:autoTitleDeleted val="${chart.title ? "0" : "1"}"/>`;

  const catAxisId = 1001;
  const valAxisId = 1002;
  const lastRow = chart.categories.length + 1;
  const catXml = `<c:cat>${buildStrRefXml(`Sheet1!$A$2:$A$${lastRow}`, chart.categories)}</c:cat>`;

  let plotInnerXml = "";
  let axesXml = "";

  if (chart.chartType === "pie") {
    const s = chart.series[0];
    if (s) {
      const col = excelColumnLetter(1);
      const dPts = chart.categories
        .map((_, idx) => {
          const sliceHex = palette[idx % palette.length] ?? "6D4AFF";
          return (
            `<c:dPt><c:idx val="${idx}"/><c:bubble3D val="0"/>` +
            `<c:spPr><a:solidFill><a:srgbClr val="${sliceHex}"/></a:solidFill>` +
            `<a:ln w="9525"><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill></a:ln></c:spPr></c:dPt>`
          );
        })
        .join("");
      plotInnerXml =
        `<c:pieChart><c:varyColors val="1"/>` +
        `<c:ser><c:idx val="0"/><c:order val="0"/>` +
        `<c:tx>${buildStrRefXml(`Sheet1!$${col}$1`, [s.name])}</c:tx>` +
        `${dPts}` +
        `<c:dLbls>${buildTextPropsXml(fontFamily, 10, textHex, true, slideDir)}` +
        `<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/>` +
        `<c:showSerName val="0"/><c:showPercent val="1"/><c:showLeaderLines val="1"/></c:dLbls>` +
        `${catXml}<c:val>${buildNumRefXml(`Sheet1!$${col}$2:$${col}$${lastRow}`, s.values)}</c:val></c:ser>` +
        `<c:firstSliceAng val="0"/></c:pieChart>`;
    }
  } else if (chart.chartType === "line") {
    const seriesXml = chart.series
      .map((s, sIdx) => {
        const col = excelColumnLetter(sIdx + 1);
        const colorHex = s.color
          ? stripHash(s.color)
          : (palette[sIdx % palette.length] ?? "6D4AFF");
        return (
          `<c:ser><c:idx val="${sIdx}"/><c:order val="${sIdx}"/>` +
          `<c:tx>${buildStrRefXml(`Sheet1!$${col}$1`, [s.name])}</c:tx>` +
          `<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill></a:ln></c:spPr>` +
          `<c:marker><c:symbol val="circle"/><c:size val="6"/>` +
          `<c:spPr><a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
          `<a:ln w="9525"><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill></a:ln></c:spPr></c:marker>` +
          `${catXml}<c:val>${buildNumRefXml(`Sheet1!$${col}$2:$${col}$${lastRow}`, s.values)}</c:val><c:smooth val="0"/></c:ser>`
        );
      })
      .join("");
    plotInnerXml =
      `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>` +
      `${seriesXml}` +
      `<c:marker val="1"/><c:smooth val="0"/>` +
      `<c:axId val="${catAxisId}"/><c:axId val="${valAxisId}"/></c:lineChart>`;
  } else {
    const seriesXml = chart.series
      .map((s, sIdx) => {
        const col = excelColumnLetter(sIdx + 1);
        const colorHex = s.color
          ? stripHash(s.color)
          : (palette[sIdx % palette.length] ?? "6D4AFF");
        return (
          `<c:ser><c:idx val="${sIdx}"/><c:order val="${sIdx}"/>` +
          `<c:tx>${buildStrRefXml(`Sheet1!$${col}$1`, [s.name])}</c:tx>` +
          `<c:spPr><a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
          `<a:ln><a:noFill/></a:ln></c:spPr>` +
          `<c:invertIfNegative val="0"/>` +
          `${catXml}<c:val>${buildNumRefXml(`Sheet1!$${col}$2:$${col}$${lastRow}`, s.values)}</c:val></c:ser>`
        );
      })
      .join("");
    plotInnerXml =
      `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>` +
      `${seriesXml}` +
      `<c:gapWidth val="120"/>` +
      `<c:axId val="${catAxisId}"/><c:axId val="${valAxisId}"/></c:barChart>`;
  }

  if (chart.chartType !== "pie") {
    const catOrientation = slideDir === "rtl" ? "maxMin" : "minMax";
    const valCrosses = slideDir === "rtl" ? "max" : "autoZero";
    axesXml =
      `<c:catAx><c:axId val="${catAxisId}"/>` +
      `<c:scaling><c:orientation val="${catOrientation}"/></c:scaling>` +
      `<c:delete val="0"/><c:axPos val="b"/>` +
      `<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
      `<c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="${gridHex}"/></a:solidFill></a:ln></c:spPr>` +
      `${buildTextPropsXml(fontFamily, 10.5, mutedHex, false, slideDir)}` +
      `<c:crossAx val="${valAxisId}"/><c:crosses val="autoZero"/>` +
      `<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>` +
      `<c:valAx><c:axId val="${valAxisId}"/>` +
      `<c:scaling><c:orientation val="minMax"/></c:scaling>` +
      `<c:delete val="0"/><c:axPos val="${slideDir === "rtl" ? "r" : "l"}"/>` +
      `<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${gridHex}"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>` +
      `<c:numFmt formatCode="General" sourceLinked="1"/>` +
      `<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
      `<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>` +
      `${buildTextPropsXml(fontFamily, 10, mutedHex, false, "ltr")}` +
      `<c:crossAx val="${catAxisId}"/><c:crosses val="${valCrosses}"/>` +
      `<c:crossBetween val="between"/></c:valAx>`;
  }

  const showLegend = chart.chartType === "pie" || chart.series.length > 1;
  const legendXml = showLegend
    ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>` +
      `${buildTextPropsXml(fontFamily, 10.5, textHex, false, slideDir)}</c:legend>`
    : "";

  const langTag = slideDir === "rtl" ? "fa-IR" : "en-US";
  return (
    `${XML_HEADER}<c:chartSpace xmlns:c="${CHART_NS}" xmlns:a="${DRAWING_NS}" xmlns:r="${REL_NS}">` +
    `<c:lang val="${langTag}"/>` +
    `<c:roundedCorners val="0"/>` +
    `<c:chart>${titleXml}${autoTitleDeleted}` +
    `<c:plotArea><c:layout/>${plotInnerXml}${axesXml}` +
    `<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>` +
    `${legendXml}` +
    `<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill>` +
    `<a:ln w="9525"><a:solidFill><a:srgbClr val="${gridHex}"/></a:solidFill></a:ln></c:spPr>` +
    `<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData>` +
    `</c:chartSpace>`
  );
}

export function buildChartPartEntry(
  chartIdx: number,
  chart: ChartElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
): ChartPartEntry {
  return {
    fileName: `chart${chartIdx}.xml`,
    xml: buildChartXml(chart, theme, slideDir),
    xlsxFileName: `Microsoft_Excel_Worksheet${chartIdx}.xlsx`,
    xlsxBytes: buildChartWorkbookXlsx(chart),
  };
}

export function chartGraphicFrameXml(opts: {
  readonly shapeId: number;
  readonly name: string;
  readonly relId: string;
  readonly xIn: number;
  readonly yIn: number;
  readonly wIn: number;
  readonly hIn: number;
}): string {
  return (
    `<p:graphicFrame>` +
    `<p:nvGraphicFramePr>` +
    `<p:cNvPr id="${opts.shapeId}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvGraphicFramePr/>` +
    `<p:nvPr/>` +
    `</p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/>` +
    `<a:ext cx="${Math.max(12700, inToEmu(opts.wIn))}" cy="${Math.max(12700, inToEmu(opts.hIn))}"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="${CHART_NS}">` +
    `<c:chart xmlns:c="${CHART_NS}" xmlns:r="${REL_NS}" r:id="${opts.relId}"/>` +
    `</a:graphicData></a:graphic>` +
    `</p:graphicFrame>`
  );
}
