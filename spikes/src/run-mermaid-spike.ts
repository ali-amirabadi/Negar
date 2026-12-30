import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { strToU8, zipSync } from "fflate";
import { resolveConfig } from "@mermaid-js/core/config";
import { layered, pxProfile } from "@mermaid-js/core/layout";
import { resolveLimits } from "@mermaid-js/core/limits";
import { preprocess } from "@mermaid-js/core/preprocess";
import { tableMeasurer } from "@mermaid-js/core/text";
import { createTheme, loadTheme } from "@mermaid-js/core/theme";
import { flowchart } from "@mermaid-js/diagram-flowchart";
import { sequence } from "@mermaid-js/diagram-sequence";
import { segmentBidiRuns } from "./bidi-segment.ts";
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
import { validateOoxmlBuffer } from "./validate-ooxml.ts";

const OUT_PATH = resolve(import.meta.dirname, "../out/spike-mermaid.pptx");

const FLOWCHART_TD_SRC = `flowchart TD
    A["شروع پردازش (Start)"] --> B{"آیا داده معتبر است؟"}
    B -->|"بله Yes"| C("ذخیره در پایگاه داده DB")
    B -->|"خیر No"| D["گزارش خطا (Error)"]
    C --> E(("پایان Done"))
    D --> E`;

const SEQUENCE_SRC = `sequenceDiagram
    participant C as کلاینت Client
    participant S as سرور API
    participant DB as پایگاه داده DB
    C->>S: درخواست ورود (Login)
    S->>DB: بررسی اعتبار کاربر
    Note over S,DB: بررسی کش Redis
    DB-->>S: نتیجه OK
    S-->>C: ارسال توکن JWT`;

const FLOWCHART_RL_SRC = `flowchart RL
    subgraph Stage["خط لوله پردازش (Pipeline)"]
        direction RL
        IF["واکشی (IF)"] --> ID["رمزگشایی (ID)"]
        ID --> EX["اجرا (EX)"]
    end
    EX --> MEM{"دسترسی حافظه؟"}
    MEM -->|"بله Hit"| WB["بازنویسی (WB)"]
    MEM -->|"خیر Miss"| ST["توقف (Stall)"]
    ST --> WB`;

interface Pt {
  x: number;
  y: number;
}

function xmlHeader(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
}

function measuredLinesToStrings(lines: readonly (readonly { readonly text: string }[])[]): string[] {
  return lines.map((runs) => runs.map((r) => r.text).join(""));
}

function stripOuterQuotes(s: string): string {
  const trimmed = s.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function bidiRunsXml(text: string, sizePt: number, color: string, bold = false): string {
  const runs = segmentBidiRuns(stripOuterQuotes(text), "fa-IR");
  const sz = Math.round(sizePt * 100);
  const b = bold ? ' b="1"' : "";
  return runs
    .map((r) => {
      const alt = r.lang === "fa-IR" ? "en-US" : "fa-IR";
      return `<a:r><a:rPr lang="${r.lang}" altLang="${alt}" sz="${sz}"${b} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${escapeXml(FONTS.persian)}"/><a:ea typeface="${escapeXml(FONTS.persian)}"/><a:cs typeface="${escapeXml(FONTS.persian)}"/></a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`;
    })
    .join("");
}

function buildTextParagraphs(
  lines: readonly string[],
  sizePt: number,
  color: string,
  bold = false,
  align: "ctr" | "r" | "l" = "ctr",
): string {
  const effective = lines.length > 0 ? lines : [""];
  return effective
    .map(
      (line) =>
        `<a:p><a:pPr algn="${align}" rtl="1"/>${bidiRunsXml(line, sizePt, color, bold)}<a:endParaRPr lang="fa-IR"/></a:p>`,
    )
    .join("");
}

function shapeXml(opts: {
  id: number;
  name: string;
  prst: "rect" | "roundRect" | "diamond" | "ellipse" | "flowChartTerminator";
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  fill?: string;
  stroke?: string;
  strokePt?: number;
  dash?: "dash" | "solid";
  paragraphsXml: string;
  anchor?: "t" | "ctr" | "b";
  lInsIn?: number;
  rInsIn?: number;
  tInsIn?: number;
  bInsIn?: number;
}): string {
  const avLst =
    opts.prst === "roundRect"
      ? '<a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst>'
      : "<a:avLst/>";
  const fillXml = opts.fill
    ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>`
    : "<a:noFill/>";
  const dashXml = opts.dash === "dash" ? '<a:prstDash val="dash"/>' : "";
  const lnXml = opts.stroke
    ? `<a:ln w="${Math.round((opts.strokePt ?? 1.5) * 12700)}"><a:solidFill><a:srgbClr val="${opts.stroke}"/></a:solidFill>${dashXml}</a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  const lIns = inToEmu(opts.lInsIn ?? 0.08);
  const rIns = inToEmu(opts.rInsIn ?? 0.08);
  const tIns = inToEmu(opts.tInsIn ?? 0.04);
  const bIns = inToEmu(opts.bInsIn ?? 0.04);
  const anchor = opts.anchor ?? "ctr";
  return `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/><a:ext cx="${Math.max(12700, inToEmu(opts.wIn))}" cy="${Math.max(12700, inToEmu(opts.hIn))}"/></a:xfrm><a:prstGeom prst="${opts.prst}">${avLst}</a:prstGeom>${fillXml}${lnXml}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="${lIns}" rIns="${rIns}" tIns="${tIns}" bIns="${bIns}" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`;
}

function sideToConnIdx(
  side: string,
  prst: "rect" | "roundRect" | "diamond" | "ellipse",
): number {
  if (prst === "ellipse") {
    switch (side) {
      case "top":
        return 0;
      case "left":
        return 2;
      case "bottom":
        return 4;
      case "right":
        return 6;
      default:
        return 4;
    }
  }
  switch (side) {
    case "top":
      return 0;
    case "left":
      return 1;
    case "bottom":
      return 2;
    case "right":
      return 3;
    default:
      return 2;
  }
}

function connectorXml(opts: {
  id: number;
  name: string;
  x1In: number;
  y1In: number;
  x2In: number;
  y2In: number;
  stroke: string;
  strokePt?: number;
  dash?: "dash" | "solid";
  arrowEnd?: boolean;
  arrowStart?: boolean;
  prst?: "straightConnector1" | "bentConnector2" | "bentConnector3";
  stCxn?: { readonly id: number; readonly idx: number };
  endCxn?: { readonly id: number; readonly idx: number };
  rot?: number;
  adj1?: number;
}): string {
  const minX = Math.min(opts.x1In, opts.x2In);
  const minY = Math.min(opts.y1In, opts.y2In);
  let wEmu = Math.max(0, inToEmu(Math.abs(opts.x2In - opts.x1In)));
  let hEmu = Math.max(0, inToEmu(Math.abs(opts.y2In - opts.y1In)));
  let offX = inToEmu(minX);
  let offY = inToEmu(minY);
  let flipH = opts.x2In < opts.x1In;
  let flipV = opts.y2In < opts.y1In;
  // PowerPoint rotates connector bounds around center; swap ext for 90°/270° rotations so
  // horizontal-first bentConnector3 matches the requested bounding box exactly.
  const rotAttr = opts.rot ? ` rot="${opts.rot}"` : "";
  if (opts.rot === 5400000) {
    // 90° CW maps local +X -> screen +Y (down) and local +Y -> screen -X (left).
    // Swap ext so rotated bounds match [minX..maxX, minY..maxY], then flip in local axes:
    //   flipH mirrors screen Y (for y2 < y1); flipV mirrors screen X (for x2 > x1).
    const cx = offX + wEmu / 2;
    const cy = offY + hEmu / 2;
    const tmp = wEmu;
    wEmu = hEmu;
    hEmu = tmp;
    offX = Math.round(cx - wEmu / 2);
    offY = Math.round(cy - hEmu / 2);
    flipH = opts.y2In < opts.y1In;
    flipV = opts.x2In > opts.x1In;
  }
  const flipHAttr = flipH ? ' flipH="1"' : "";
  const flipVAttr = flipV ? ' flipV="1"' : "";
  const dashXml = opts.dash === "dash" ? '<a:prstDash val="dash"/>' : "";
  const headXml = opts.arrowStart ? '<a:headEnd type="triangle" w="med" len="med"/>' : "";
  const tailXml = opts.arrowEnd ? '<a:tailEnd type="triangle" w="med" len="med"/>' : "";
  const prst = opts.prst ?? "straightConnector1";
  const avLst =
    opts.adj1 !== undefined && prst === "bentConnector3"
      ? `<a:avLst><a:gd name="adj1" fmla="val ${Math.round(opts.adj1)}"/></a:avLst>`
      : "<a:avLst/>";
  const cxnChildren =
    (opts.stCxn ? `<a:stCxn id="${opts.stCxn.id}" idx="${opts.stCxn.idx}"/>` : "") +
    (opts.endCxn ? `<a:endCxn id="${opts.endCxn.id}" idx="${opts.endCxn.idx}"/>` : "");
  const cNvCxnSpPr = cxnChildren
    ? `<p:cNvCxnSpPr>${cxnChildren}</p:cNvCxnSpPr>`
    : "<p:cNvCxnSpPr/>";
  return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>${cNvCxnSpPr}<p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm${rotAttr}${flipHAttr}${flipVAttr}><a:off x="${offX}" y="${offY}"/><a:ext cx="${wEmu}" cy="${hEmu}"/></a:xfrm><a:prstGeom prst="${prst}">${avLst}</a:prstGeom><a:ln w="${Math.round((opts.strokePt ?? 1.5) * 12700)}"><a:solidFill><a:srgbClr val="${opts.stroke}"/></a:solidFill>${dashXml}${headXml}${tailXml}</a:ln></p:spPr></p:cxnSp>`;
}

function getConnPointIn(
  node: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  side: string,
): Pt {
  switch (side) {
    case "top":
      return { x: node.x + node.w / 2, y: node.y };
    case "bottom":
      return { x: node.x + node.w / 2, y: node.y + node.h };
    case "left":
      return { x: node.x, y: node.y + node.h / 2 };
    case "right":
      return { x: node.x + node.w, y: node.y + node.h / 2 };
    default:
      return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
  }
}

function slideHeader(title: string, subtitle: string): string {
  const bar = shapeXml({
    id: 2,
    name: "AccentBar",
    prst: "rect",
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
  });
  const titleShape = shapeXml({
    id: 3,
    name: "Title",
    prst: "rect",
    xIn: 0.6,
    yIn: 0.25,
    wIn: 12.133,
    hIn: 0.6,
    paragraphsXml: buildTextParagraphs([title], 24, COLORS.ink, true, "r"),
    anchor: "t",
    lInsIn: 0,
    rInsIn: 0,
    tInsIn: 0,
    bInsIn: 0,
  });
  const subShape = shapeXml({
    id: 4,
    name: "Subtitle",
    prst: "rect",
    xIn: 0.6,
    yIn: 0.85,
    wIn: 12.133,
    hIn: 0.4,
    paragraphsXml: buildTextParagraphs([subtitle], 12, COLORS.muted, false, "r"),
    anchor: "t",
    lInsIn: 0,
    rInsIn: 0,
    tInsIn: 0,
    bInsIn: 0,
  });
  return bar + titleShape + subShape;
}

function mapFlowchartPrst(
  vertexType: string | undefined,
): "rect" | "roundRect" | "diamond" | "ellipse" {
  switch (vertexType) {
    case "diamond":
    case "decision":
      return "diamond";
    case "circle":
    case "doublecircle":
    case "ellipse":
      return "ellipse";
    case "round":
    case "stadium":
      return "roundRect";
    default:
      return "rect";
  }
}

const FA_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Wraps Mermaid's built-in tableMeasurer to give Persian/Arabic glyphs extra headroom
 * (Vazirmatn metrics differ slightly from Latin fallback tables) so native OOXML nodes
 * fit Persian text cleanly without post-layout inflation overlapping edges.
 */
function createPersianMeasurer(): typeof tableMeasurer {
  return {
    ...tableMeasurer,
    width(text, font, style) {
      const base = tableMeasurer.width(text, font, style);
      return FA_CHAR_RE.test(text) ? base * 1.15 + 8 : base;
    },
  };
}

const persianMeasurer = createPersianMeasurer();

function buildFlowchartSlide(
  title: string,
  subtitle: string,
  src: string,
  config: ReturnType<typeof resolveConfig>,
  themeSpec: Awaited<ReturnType<typeof loadTheme>>,
): { xml: string; stats: string } {
  const theme = createTheme(themeSpec, { diagram: flowchart.theme, cssVariables: false });
  const warnings: unknown[] = [];
  const ctx = {
    config,
    measurer: persianMeasurer,
    units: pxProfile,
    theme,
    securityLevel: "strict" as const,
    idPrefix: "negar-fc",
    version: "13.0.0",
    limits: resolveLimits(config),
    layout: (graph: Parameters<typeof layered>[0]) => layered(graph, { config }),
    warn: (w: unknown) => warnings.push(w),
  };
  const parsed = flowchart.parse(src, { config, preprocessed: preprocess(src) });
  if (parsed.diagnostics.some((d) => d.severity === "error")) {
    throw new Error(`Flowchart parse error: ${JSON.stringify(parsed.diagnostics)}`);
  }
  const layout = flowchart.layout(parsed.model, ctx);

  // Fit diagram inside safe slide box (x: 0.6..12.733, y: 1.4..7.05)
  const boxX = 0.6;
  const boxY = 1.4;
  const boxW = 12.133;
  const boxH = 5.65;
  const scale = Math.min(boxW / Math.max(layout.width, 1), boxH / Math.max(layout.height, 1), 1 / 52);
  const drawW = layout.width * scale;
  const drawH = layout.height * scale;
  const offX = boxX + (boxW - drawW) / 2;
  const offY = boxY + (boxH - drawH) / 2;
  const tx = (px: number) => offX + px * scale;
  const ty = (py: number) => offY + py * scale;

  let nextId = 10;
  const shapes: string[] = [slideHeader(title, subtitle)];

  // 1. Subgraph groups (background panels first)
  const groupTitleById = new Map<string, string>();
  for (const sg of parsed.model.subgraphs) {
    groupTitleById.set(sg.id, sg.title || sg.id);
  }
  for (const [gid, g] of layout.groups.entries()) {
    const gx = tx(g.x - g.width / 2);
    const gy = ty(g.y - g.height / 2);
    const gw = g.width * scale;
    const gh = g.height * scale;
    const label = groupTitleById.get(gid) ?? gid;
    shapes.push(
      shapeXml({
        id: nextId++,
        name: `Subgraph_${gid}`,
        prst: "roundRect",
        xIn: gx,
        yIn: gy,
        wIn: gw,
        hIn: gh,
        fill: "F1EEFF",
        stroke: COLORS.violet,
        strokePt: 1.25,
        dash: "dash",
        paragraphsXml: buildTextParagraphs([label], 11, COLORS.violet, true, "ctr"),
        anchor: "t",
        tInsIn: 0.08,
      }),
    );
  }

  // 2. Pre-allocate node shape IDs and slide-space boxes so connectors glue via <a:stCxn>/<a:endCxn>
  const vertexById = new Map(parsed.model.vertices.map((v) => [v.id, v]));
  const nodeBoxById = new Map<
    string,
    { id: number; x: number; y: number; w: number; h: number; prst: ReturnType<typeof mapFlowchartPrst> }
  >();
  for (const [nid, ln] of layout.nodes.entries()) {
    const v = vertexById.get(nid);
    if (!v) continue;
    const prst = mapFlowchartPrst(v.type);
    const nx = tx(ln.x - ln.width / 2);
    const ny = ty(ln.y - ln.height / 2);
    const nw = ln.width * scale;
    const nh = ln.height * scale;
    nodeBoxById.set(nid, { id: nextId++, x: nx, y: ny, w: nw, h: nh, prst });
  }

  // 3. Emit nodes BEFORE connectors so arrowheads remain crisp and never clipped by node borders.
  const nodeShapes: string[] = [];
  for (const [nid, box] of nodeBoxById.entries()) {
    const v = vertexById.get(nid);
    if (!v) continue;
    const fill =
      box.prst === "diamond"
        ? "FEF3C7"
        : box.prst === "ellipse"
          ? "CCFBF1"
          : COLORS.white;
    const stroke =
      box.prst === "diamond"
        ? COLORS.saffron
        : box.prst === "ellipse"
          ? COLORS.turquoise
          : COLORS.violet;
    const fontPt = box.prst === "diamond" ? 10.5 : 12.5;
    nodeShapes.push(
      shapeXml({
        id: box.id,
        name: `Node_${nid}`,
        prst: box.prst,
        xIn: box.x,
        yIn: box.y,
        wIn: box.w,
        hIn: box.h,
        fill,
        stroke,
        strokePt: 2,
        paragraphsXml: buildTextParagraphs([v.text || v.id], fontPt, COLORS.ink, true, "ctr"),
        anchor: "ctr",
        lInsIn: box.prst === "diamond" ? 0 : 0.08,
        rInsIn: box.prst === "diamond" ? 0 : 0.08,
        tInsIn: box.prst === "diamond" ? 0 : 0.04,
        bInsIn: box.prst === "diamond" ? 0 : 0.04,
      }),
    );
  }
  shapes.push(...nodeShapes);

  // 4. Glued connectors (straightConnector1 for aligned/short edges, bentConnector3 for elbows).
  // In PowerPoint DrawingML, bentConnector3 rot=0 is H-V-H; rot=90deg (5400000) is V-H-V.
  const edgeViewById = new Map<
    string,
    { source: string; target: string; text: string; stroke: string; arrowEnd: boolean }
  >();
  const flowPrepared = layout.flow;
  if (flowPrepared) {
    for (const ev of flowPrepared.edges) {
      edgeViewById.set(ev.id, {
        source: ev.source,
        target: ev.target,
        text: ev.edge.text ?? "",
        stroke: ev.edge.stroke,
        arrowEnd: ev.edge.type !== "arrow_open",
      });
    }
  } else {
    for (const e of parsed.model.edges) {
      edgeViewById.set(`${e.start}-${e.end}`, {
        source: e.start,
        target: e.end,
        text: e.text ?? "",
        stroke: e.stroke,
        arrowEnd: e.type !== "arrow_open",
      });
    }
  }

  const labelShapes: string[] = [];
  for (const [eid, le] of layout.edges.entries()) {
    const meta = edgeViewById.get(eid);
    if (!meta) continue;
    const srcNode = nodeBoxById.get(meta.source);
    const dstNode = nodeBoxById.get(meta.target);
    if (!srcNode || !dstNode) continue;

    const stSide = le.ports.source;
    const endSide = le.ports.target;
    const pStart = getConnPointIn(srcNode, stSide);
    const pEnd = getConnPointIn(dstNode, endSide);
    const isStraight =
      Math.abs(pStart.x - pEnd.x) < 0.08 || Math.abs(pStart.y - pEnd.y) < 0.08;
    const isHorizontalEdge = stSide === "left" || stSide === "right";
    shapes.push(
      connectorXml({
        id: nextId++,
        name: `Edge_${eid}`,
        x1In: pStart.x,
        y1In: pStart.y,
        x2In: pEnd.x,
        y2In: pEnd.y,
        stroke: COLORS.ink,
        strokePt: meta.stroke === "thick" ? 2.5 : 1.6,
        dash: meta.stroke === "dotted" ? "dash" : "solid",
        arrowEnd: meta.arrowEnd,
        prst: isStraight ? "straightConnector1" : "bentConnector3",
        ...(!isHorizontalEdge && !isStraight ? { rot: 5400000 } : {}),
        stCxn: { id: srcNode.id, idx: sideToConnIdx(stSide, srcNode.prst) },
        endCxn: { id: dstNode.id, idx: sideToConnIdx(endSide, dstNode.prst) },
      }),
    );
    if (meta.text && le.label) {
      const lx = isHorizontalEdge ? tx(le.label.x) : (pStart.x + pEnd.x) / 2 + (pEnd.x < pStart.x ? -0.35 : 0.35);
      const ly = isHorizontalEdge ? ty(le.label.y) : (pStart.y + pEnd.y) / 2;
      const clean = stripOuterQuotes(meta.text);
      const lw = Math.max(0.95, clean.length * 0.1 + 0.35);
      const lh = 0.34;
      labelShapes.push(
        shapeXml({
          id: nextId++,
          name: `EdgeLabel_${eid}`,
          prst: "roundRect",
          xIn: lx - lw / 2,
          yIn: ly - lh / 2,
          wIn: lw,
          hIn: lh,
          fill: COLORS.paper,
          stroke: COLORS.borderLight,
          strokePt: 0.75,
          paragraphsXml: buildTextParagraphs([clean], 11, COLORS.ink, true, "ctr"),
          anchor: "ctr",
          lInsIn: 0.04,
          rInsIn: 0.04,
          tInsIn: 0.02,
          bInsIn: 0.02,
        }),
      );
    }
  }

  shapes.push(...labelShapes);

  return {
    xml: slideShell(COLORS.paper, shapes.join("")),
    stats: `nodes=${layout.nodes.size} edges=${layout.edges.size} groups=${layout.groups.size} dir=${layout.direction} warnings=${warnings.length} size=${Math.round(layout.width)}x${Math.round(layout.height)}px scale=${scale.toFixed(5)}`,
  };
}

function buildSequenceSlide(
  title: string,
  subtitle: string,
  src: string,
  config: ReturnType<typeof resolveConfig>,
  themeSpec: Awaited<ReturnType<typeof loadTheme>>,
): { xml: string; stats: string } {
  const theme = createTheme(themeSpec, { diagram: sequence.theme, cssVariables: false });
  const warnings: unknown[] = [];
  const ctx = {
    config,
    measurer: persianMeasurer,
    units: pxProfile,
    theme,
    securityLevel: "strict" as const,
    idPrefix: "negar-seq",
    version: "13.0.0",
    limits: resolveLimits(config),
    layout: (graph: Parameters<typeof layered>[0]) => layered(graph, { config }),
    warn: (w: unknown) => warnings.push(w),
  };
  const parsed = sequence.parse(src, { config, preprocessed: preprocess(src) });
  if (parsed.diagnostics.some((d) => d.severity === "error")) {
    throw new Error(`Sequence parse error: ${JSON.stringify(parsed.diagnostics)}`);
  }
  const layout = sequence.layout(parsed.model, ctx);

  const boxX = 0.6;
  const boxY = 1.4;
  const boxW = 12.133;
  const boxH = 5.65;
  const bw = Math.max(layout.bounds.width, 1);
  const bh = Math.max(layout.bounds.height, 1);
  const scale = Math.min(boxW / bw, boxH / bh, 1 / 52);
  const offX = boxX + (boxW - bw * scale) / 2 - layout.bounds.x * scale;
  const offY = boxY + (boxH - bh * scale) / 2 - layout.bounds.y * scale;
  const tx = (px: number) => offX + px * scale;
  const ty = (py: number) => offY + py * scale;

  let nextId = 10;
  const shapes: string[] = [slideHeader(title, subtitle)];

  // 1. Lifelines first (behind participants & arrows)
  for (const p of layout.participants) {
    shapes.push(
      connectorXml({
        id: nextId++,
        name: `Lifeline_${p.id}`,
        x1In: tx(p.lifeline.x),
        y1In: ty(p.lifeline.y1),
        x2In: tx(p.lifeline.x),
        y2In: ty(p.lifeline.y2),
        stroke: COLORS.muted,
        strokePt: 1.2,
        dash: "dash",
      }),
    );
  }

  // 2. Participant top & mirrored bottom boxes
  for (const p of layout.participants) {
    const labelText = measuredLinesToStrings(p.label.lines).join(" ");
    const xIn = tx(p.x);
    const wIn = Math.max(1.8, p.width * scale);
    const cx = tx(p.x + p.width / 2);
    const hIn = Math.max(0.55, p.height * scale);
    shapes.push(
      shapeXml({
        id: nextId++,
        name: `ActorTop_${p.id}`,
        prst: "roundRect",
        xIn: cx - wIn / 2,
        yIn: ty(p.top),
        wIn,
        hIn,
        fill: COLORS.violet,
        stroke: COLORS.ink,
        strokePt: 1.25,
        paragraphsXml: buildTextParagraphs([labelText], 13, COLORS.white, true, "ctr"),
        anchor: "ctr",
      }),
    );
    if (p.bottom !== undefined) {
      shapes.push(
        shapeXml({
          id: nextId++,
          name: `ActorBottom_${p.id}`,
          prst: "roundRect",
          xIn: cx - wIn / 2,
          yIn: ty(p.bottom),
          wIn,
          hIn,
          fill: "EDE9FE",
          stroke: COLORS.violet,
          strokePt: 1.25,
          paragraphsXml: buildTextParagraphs([labelText], 12.5, COLORS.ink, true, "ctr"),
          anchor: "ctr",
        }),
      );
    }
    void xIn;
  }

  // 3. Notes
  for (const n of layout.notes) {
    const noteLines = measuredLinesToStrings(n.label.text.lines);
    shapes.push(
      shapeXml({
        id: nextId++,
        name: `Note_${n.ast}`,
        prst: "rect",
        xIn: tx(n.x),
        yIn: ty(n.y),
        wIn: n.width * scale,
        hIn: n.height * scale,
        fill: "FEF3C7",
        stroke: COLORS.saffron,
        strokePt: 1.25,
        paragraphsXml: buildTextParagraphs(noteLines, 11.5, COLORS.ink, false, "ctr"),
        anchor: "ctr",
      }),
    );
  }

  // 4. Messages (arrows + floating label boxes)
  for (const m of layout.messages) {
    const isDotted = m.arrow.includes("dotted");
    shapes.push(
      connectorXml({
        id: nextId++,
        name: `Msg_${m.from}_${m.to}`,
        x1In: tx(m.startX),
        y1In: ty(m.y),
        x2In: tx(m.stopX),
        y2In: ty(m.y),
        stroke: isDotted ? COLORS.turquoise : COLORS.ink,
        strokePt: 1.8,
        dash: isDotted ? "dash" : "solid",
        arrowEnd: true,
        arrowStart: m.arrow.includes("bidirectional"),
      }),
    );
    if (m.label) {
      const msgText = measuredLinesToStrings(m.label.text.lines).join(" ");
      const midX = tx((m.startX + m.stopX) / 2);
      const labelY = ty(m.y) - 0.34;
      const lw = Math.max(1.8, msgText.length * 0.1 + 0.4);
      shapes.push(
        shapeXml({
          id: nextId++,
          name: `MsgLabel_${m.ast}`,
          prst: "roundRect",
          xIn: midX - lw / 2,
          yIn: labelY,
          wIn: lw,
          hIn: 0.3,
          fill: COLORS.paper,
          paragraphsXml: buildTextParagraphs([msgText], 11.5, COLORS.ink, true, "ctr"),
          anchor: "ctr",
          lInsIn: 0.04,
          rInsIn: 0.04,
          tInsIn: 0.01,
          bInsIn: 0.01,
        }),
      );
    }
  }

  return {
    xml: slideShell(COLORS.paper, shapes.join("")),
    stats: `participants=${layout.participants.length} messages=${layout.messages.length} notes=${layout.notes.length} warnings=${warnings.length} bounds=${Math.round(bw)}x${Math.round(bh)}px scale=${scale.toFixed(5)}`,
  };
}

function slideShell(bgHex: string, shapesXml: string): string {
  return `${xmlHeader()}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapesXml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function buildContentTypes(slideCount: number): string {
  const slides = Array.from({ length: slideCount }, (_, i) =>
    `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
  ).join("");
  return `${xmlHeader()}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/slideLayouts/slideLayout2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>${slides}</Types>`;
}

function buildTheme(): string {
  return `${xmlHeader()}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Negar"><a:themeElements><a:clrScheme name="Negar"><a:dk1><a:srgbClr val="${COLORS.ink}"/></a:dk1><a:lt1><a:srgbClr val="${COLORS.paper}"/></a:lt1><a:dk2><a:srgbClr val="${COLORS.night}"/></a:dk2><a:lt2><a:srgbClr val="${COLORS.white}"/></a:lt2><a:accent1><a:srgbClr val="${COLORS.violet}"/></a:accent1><a:accent2><a:srgbClr val="${COLORS.turquoise}"/></a:accent2><a:accent3><a:srgbClr val="${COLORS.saffron}"/></a:accent3><a:accent4><a:srgbClr val="${COLORS.violet}"/></a:accent4><a:accent5><a:srgbClr val="${COLORS.turquoise}"/></a:accent5><a:accent6><a:srgbClr val="${COLORS.saffron}"/></a:accent6><a:hlink><a:srgbClr val="${COLORS.violet}"/></a:hlink><a:folHlink><a:srgbClr val="${COLORS.turquoise}"/></a:folHlink></a:clrScheme><a:fontScheme name="Negar"><a:majorFont><a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/></a:majorFont><a:minorFont><a:latin typeface="${FONTS.persian}"/><a:ea typeface="${FONTS.persian}"/><a:cs typeface="${FONTS.persian}"/></a:minorFont></a:fontScheme><a:fmtScheme name="Negar"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/></a:theme>`;
}

function packagePptx(slidesXml: string[]): Uint8Array {
  const mtime = fixedZipDate();
  const files: Record<string, Uint8Array> = {};
  const addXml = (path: string, xml: string) => {
    files[path] = strToU8(xml);
  };
  const presRels: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
    ...slidesXml.map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${idx + 1}.xml"/>`,
    ),
    `<Relationship Id="rId${slidesXml.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>`,
    `<Relationship Id="rId${slidesXml.length + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>`,
    `<Relationship Id="rId${slidesXml.length + 4}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`,
    `<Relationship Id="rId${slidesXml.length + 5}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>`,
  ];
  const sldIds = slidesXml
    .map((_, idx) => `<p:sldId id="${256 + idx}" r:id="rId${idx + 2}"/>`)
    .join("");

  addXml("[Content_Types].xml", buildContentTypes(slidesXml.length));
  addXml(
    "_rels/.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
  );
  addXml(
    "ppt/presentation.xml",
    `${xmlHeader()}<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" rtl="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIds}</p:sldIdLst><p:sldSz cx="${SLIDE_WIDTH_EMU}" cy="${SLIDE_HEIGHT_EMU}"/><p:notesSz cx="${SLIDE_HEIGHT_EMU}" cy="${SLIDE_WIDTH_EMU}"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="fa-IR"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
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
    `${xmlHeader()}<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId3"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
  );
  addXml(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout2.xml"/></Relationships>`,
  );
  addXml(
    "ppt/slideLayouts/slideLayout1.xml",
    `${xmlHeader()}<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  );
  addXml(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
  );
  addXml(
    "ppt/slideLayouts/slideLayout2.xml",
    `${xmlHeader()}<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank2"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  );
  addXml(
    "ppt/slideLayouts/_rels/slideLayout2.xml.rels",
    `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
  );
  slidesXml.forEach((xml, idx) => {
    addXml(`ppt/slides/slide${idx + 1}.xml`, xml);
    addXml(
      `ppt/slides/_rels/slide${idx + 1}.xml.rels`,
      `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
    );
  });

  const ordered: Record<string, Uint8Array> = {};
  for (const k of Object.keys(files).sort()) {
    const val = files[k];
    if (val) ordered[k] = val;
  }
  return zipSync(ordered, { level: 6, mtime });
}

async function main(): Promise<void> {
  const startMs = Date.now();
  const config = resolveConfig({});
  const themeSpec = await loadTheme("default");

  const s1 = buildFlowchartSlide(
    "آزمایش Mermaid v13: فلوچارت فارسی (شکل‌های بومی)",
    "چیدمان کاملاً بدون مرورگر با @mermaid-js/diagram-flowchart و تبدیل مستقیم به شکل‌ها و فلش‌های قابل ویرایش OOXML",
    FLOWCHART_TD_SRC,
    config,
    themeSpec,
  );
  const s2 = buildSequenceSlide(
    "آزمایش Mermaid v13: نمودار توالی (Sequence Diagram)",
    "چیدمان بدون مرورگر با @mermaid-js/diagram-sequence؛ خطوط حیات، فلش‌های رفت/برگشت و یادداشت همگی بومی هستند",
    SEQUENCE_SRC,
    config,
    themeSpec,
  );
  const s3 = buildFlowchartSlide(
    "آزمایش Mermaid v13: فلوچارت راست‌به‌چپ (RL) با Subgraph",
    "بررسی جهت flowchart RL و گروه (subgraph) با شرط و برچسب‌های دو‌زبانه فارسی-انگلیسی",
    FLOWCHART_RL_SRC,
    config,
    themeSpec,
  );

  const pptx = packagePptx([s1.xml, s2.xml, s3.xml]);
  const validation = validateOoxmlBuffer(pptx, OUT_PATH);
  mkdirSync(resolve(OUT_PATH, ".."), { recursive: true });
  writeFileSync(OUT_PATH, pptx);

  console.log(`Slide 1 (flowchart TD): ${s1.stats}`);
  console.log(`Slide 2 (sequence):     ${s2.stats}`);
  console.log(`Slide 3 (flowchart RL): ${s3.stats}`);
  console.log(`Wrote ${OUT_PATH} (${pptx.length} bytes) in ${Date.now() - startMs} ms`);
  console.log(`OOXML validation ok=${validation.ok} errors=${JSON.stringify(validation.errors)} warnings=${JSON.stringify(validation.warnings)}`);
  if (!validation.ok) {
    process.exitCode = 1;
  }
}

await main();
