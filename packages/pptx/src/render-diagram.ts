import { segmentBidiRuns, stripIsolates } from "@negar/bidi";
import type {
  DiagramElement,
  DiagramNodeShape,
  DiagramSide,
  LayoutRect,
  ResolvedDirection,
  ThemeTokens,
} from "@negar/core";
import { escapeXml, inToEmu, parseHexColor, ptToEmu, ptToHundredths } from "./xml.ts";

interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface RenderDiagramCtx {
  readonly theme: ThemeTokens;
  readonly slideDir: ResolvedDirection;
  allocShapeId(): number;
  registerAnimationTarget?(elementId: string, spid: number): void;
}

function rgbHex(hex: string): string {
  return parseHexColor(hex).rgb;
}

function buildTextParagraphsXml(
  lines: readonly string[],
  theme: ThemeTokens,
  sizePt: number,
  colorHex: string,
  bold: boolean,
  align: "ctr" | "r" | "l",
  baseDir: ResolvedDirection,
): string {
  const effective = lines.length > 0 ? lines : [""];
  const baseLang = baseDir === "rtl" ? "fa-IR" : "en-US";
  const rtlAttr = baseDir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  const sz = ptToHundredths(sizePt);
  const b = bold ? ' b="1"' : "";

  return effective
    .map((rawLine) => {
      const cleanLine = stripIsolates(rawLine);
      const runs = segmentBidiRuns(cleanLine, baseLang)
        .filter((r) => r.text.length > 0)
        .map((r) => {
          const latinFont =
            r.lang === "fa-IR" ? theme.typography.persianFont : theme.typography.latinFont;
          const csFont = theme.typography.persianFont;
          return (
            `<a:r><a:rPr lang="${r.lang}" sz="${sz}"${b} dirty="0">` +
            `<a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
            `<a:latin typeface="${escapeXml(latinFont)}"/>` +
            `<a:ea typeface="${escapeXml(latinFont)}"/>` +
            `<a:cs typeface="${escapeXml(csFont)}"/>` +
            `</a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`
          );
        })
        .join("");
      return `<a:p><a:pPr algn="${align}"${rtlAttr}/>${runs}<a:endParaRPr lang="${baseLang}" sz="${sz}"/></a:p>`;
    })
    .join("");
}

function shapeXml(opts: {
  readonly id: number;
  readonly name: string;
  readonly prst: DiagramNodeShape;
  readonly xIn: number;
  readonly yIn: number;
  readonly wIn: number;
  readonly hIn: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokePt?: number;
  readonly dash?: "dash" | "solid";
  readonly paragraphsXml: string;
  readonly anchor?: "t" | "ctr" | "b";
  readonly lInsIn?: number;
  readonly rInsIn?: number;
  readonly tInsIn?: number;
  readonly bInsIn?: number;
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
    ? `<a:ln w="${ptToEmu(opts.strokePt ?? 1.5)}"><a:solidFill><a:srgbClr val="${opts.stroke}"/></a:solidFill>${dashXml}</a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  const lIns = inToEmu(opts.lInsIn ?? 0.06);
  const rIns = inToEmu(opts.rInsIn ?? 0.06);
  const tIns = inToEmu(opts.tInsIn ?? 0.03);
  const bIns = inToEmu(opts.bInsIn ?? 0.03);
  const anchor = opts.anchor ?? "ctr";
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(opts.xIn)}" y="${inToEmu(opts.yIn)}"/>` +
    `<a:ext cx="${Math.max(12700, inToEmu(opts.wIn))}" cy="${Math.max(12700, inToEmu(opts.hIn))}"/></a:xfrm>` +
    `<a:prstGeom prst="${opts.prst}">${avLst}</a:prstGeom>${fillXml}${lnXml}</p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="${lIns}" rIns="${rIns}" tIns="${tIns}" bIns="${bIns}" anchor="${anchor}">` +
    `<a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphsXml}</p:txBody></p:sp>`
  );
}

/** Map OOXML connection site indices (8-site `ellipse` vs 4-site `rect`/`roundRect`/`diamond`). */
export function sideToConnectionIndex(side: DiagramSide, shape: DiagramNodeShape): number {
  if (shape === "ellipse") {
    switch (side) {
      case "top":
        return 0;
      case "left":
        return 2;
      case "bottom":
        return 4;
      case "right":
        return 6;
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
  }
}

export function getConnectionPointIn(
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  side: DiagramSide,
): Pt {
  switch (side) {
    case "top":
      return { x: box.x + box.w / 2, y: box.y };
    case "bottom":
      return { x: box.x + box.w / 2, y: box.y + box.h };
    case "left":
      return { x: box.x, y: box.y + box.h / 2 };
    case "right":
      return { x: box.x + box.w, y: box.y + box.h / 2 };
  }
}

/**
 * Emit a native OOXML `<p:cxnSp>` connector with optional `<a:stCxn>`/`<a:endCxn>` drag gluing.
 * For vertical-first `bentConnector3`, `rot="5400000"` (90° CW) swaps `ext` and maps local flips
 * via `flipH = y2 < y1` and `flipV = x2 > x1`.
 */
export function buildConnectorXml(opts: {
  readonly id: number;
  readonly name: string;
  readonly x1In: number;
  readonly y1In: number;
  readonly x2In: number;
  readonly y2In: number;
  readonly stroke: string;
  readonly strokePt?: number;
  readonly dash?: "dash" | "solid";
  readonly arrowStart?: boolean;
  readonly arrowEnd?: boolean;
  readonly prst?: "straightConnector1" | "bentConnector3";
  readonly rot?: number;
  readonly stCxn?: { readonly id: number; readonly idx: number };
  readonly endCxn?: { readonly id: number; readonly idx: number };
}): string {
  const minX = Math.min(opts.x1In, opts.x2In);
  const minY = Math.min(opts.y1In, opts.y2In);
  let wEmu = Math.max(0, inToEmu(Math.abs(opts.x2In - opts.x1In)));
  let hEmu = Math.max(0, inToEmu(Math.abs(opts.y2In - opts.y1In)));
  let offX = inToEmu(minX);
  let offY = inToEmu(minY);
  let flipH = opts.x2In < opts.x1In;
  let flipV = opts.y2In < opts.y1In;
  const rotAttr = opts.rot ? ` rot="${opts.rot}"` : "";
  if (opts.rot === 5400000) {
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
  const cxnChildren =
    (opts.stCxn ? `<a:stCxn id="${opts.stCxn.id}" idx="${opts.stCxn.idx}"/>` : "") +
    (opts.endCxn ? `<a:endCxn id="${opts.endCxn.id}" idx="${opts.endCxn.idx}"/>` : "");
  const cNvCxnSpPr = cxnChildren
    ? `<p:cNvCxnSpPr>${cxnChildren}</p:cNvCxnSpPr>`
    : "<p:cNvCxnSpPr/>";
  return (
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `${cNvCxnSpPr}<p:nvPr/></p:nvCxnSpPr>` +
    `<p:spPr><a:xfrm${rotAttr}${flipHAttr}${flipVAttr}>` +
    `<a:off x="${offX}" y="${offY}"/><a:ext cx="${wEmu}" cy="${hEmu}"/></a:xfrm>` +
    `<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>` +
    `<a:ln w="${ptToEmu(opts.strokePt ?? 1.5)}"><a:solidFill><a:srgbClr val="${opts.stroke}"/></a:solidFill>` +
    `${dashXml}${headXml}${tailXml}</a:ln></p:spPr></p:cxnSp>`
  );
}

/** Keep Persian/Latin diamond labels intact on single words inside OOXML's inscribed text rect. */
function computeDiamondFontPt(label: string, wIn: number, basePt = 10.5): number {
  const words = label
    .split(/[\s\n]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
  const longestLen = words.reduce((max, w) => Math.max(max, w.length), 1);
  const usableIn = Math.max(0.45, wIn * 0.5);
  const maxPtForWord = (usableIn / (longestLen * 0.58)) * 72;
  return Math.max(8, Math.min(basePt, Math.floor(maxPtForWord * 2) / 2));
}

function diagramPalette(theme: ThemeTokens) {
  const dark = theme.mode === "dark";
  return {
    primary: rgbHex(theme.colors.primary),
    secondary: rgbHex(theme.colors.secondary),
    accent: rgbHex(theme.colors.accent),
    ink: rgbHex(theme.colors.ink),
    muted: rgbHex(theme.colors.inkMuted),
    surface: rgbHex(theme.colors.surface),
    background: rgbHex(theme.colors.background),
    border: rgbHex(theme.colors.border),
    groupFill: dark ? "1E1B4B" : "F1EEFF",
    diamondFill: dark ? "451A03" : "FEF3C7",
    ellipseFill: dark ? "042F2E" : "CCFBF1",
    noteFill: dark ? "422006" : "FEF3C7",
    actorBottomFill: dark ? "312E81" : "EDE9FE",
    white: "FFFFFF",
  };
}

function renderFlowchartShapes(
  el: DiagramElement,
  rect: LayoutRect,
  ctx: RenderDiagramCtx,
): string[] {
  const colors = diagramPalette(ctx.theme);
  const baseDir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const dw = Math.max(el.width, 1);
  const dh = Math.max(el.height, 1);
  const scale = Math.min(rect.w / dw, rect.h / dh, 1 / 52);
  const offX = rect.x + (rect.w - dw * scale) / 2 - el.offsetX * scale;
  const offY = rect.y + (rect.h - dh * scale) / 2 - el.offsetY * scale;
  const tx = (px: number) => offX + px * scale;
  const ty = (py: number) => offY + py * scale;
  const fontScale = Math.min(1, Math.max(0.58, scale * 52));

  const out: string[] = [];

  // 1. Subgraph background panels first.
  for (const g of el.groups ?? []) {
    out.push(
      shapeXml({
        id: ctx.allocShapeId(),
        name: `Subgraph_${g.id}`,
        prst: "roundRect",
        xIn: tx(g.x),
        yIn: ty(g.y),
        wIn: g.w * scale,
        hIn: g.h * scale,
        fill: colors.groupFill,
        stroke: colors.primary,
        strokePt: 1.25,
        dash: "dash",
        paragraphsXml: buildTextParagraphsXml(
          g.label.split("\n"),
          ctx.theme,
          Math.max(8, 10.5 * fontScale),
          ctx.theme.mode === "dark" ? "C4B5FD" : colors.primary,
          true,
          "ctr",
          baseDir,
        ),
        anchor: "t",
        tInsIn: 0.05,
      }),
    );
  }

  // 2. Pre-allocate node IDs & boxes so connectors glue via `<a:stCxn>`/`<a:endCxn>`.
  const nodeMap = new Map<
    string,
    { id: number; x: number; y: number; w: number; h: number; shape: DiagramNodeShape }
  >();
  const nodes = el.nodes ?? [];
  for (const n of nodes) {
    const id = ctx.allocShapeId();
    nodeMap.set(n.id, {
      id,
      x: tx(n.x),
      y: ty(n.y),
      w: n.w * scale,
      h: n.h * scale,
      shape: n.shape,
    });
  }
  const firstNode = nodes[0];
  if (firstNode) {
    const mapped = nodeMap.get(firstNode.id);
    if (mapped) ctx.registerAnimationTarget?.(el.id, mapped.id);
  }

  // 3. Emit nodes BEFORE connectors so arrowheads remain unclipped on top of borders.
  for (const n of nodes) {
    const box = nodeMap.get(n.id);
    if (!box) continue;
    const fill =
      n.shape === "diamond"
        ? colors.diamondFill
        : n.shape === "ellipse"
          ? colors.ellipseFill
          : colors.surface;
    const stroke =
      n.shape === "diamond"
        ? colors.accent
        : n.shape === "ellipse"
          ? colors.secondary
          : colors.primary;
    const fontPt =
      n.shape === "diamond"
        ? computeDiamondFontPt(n.label, box.w, 10.5 * Math.max(0.75, fontScale))
        : Math.max(7.5, Math.min(11.5 * fontScale, box.h * 22));
    out.push(
      shapeXml({
        id: box.id,
        name: `Node_${n.id}`,
        prst: n.shape,
        xIn: box.x,
        yIn: box.y,
        wIn: box.w,
        hIn: box.h,
        fill,
        stroke,
        strokePt: 1.75,
        paragraphsXml: buildTextParagraphsXml(
          n.label.split("\n"),
          ctx.theme,
          fontPt,
          colors.ink,
          true,
          "ctr",
          baseDir,
        ),
        anchor: "ctr",
        lInsIn: n.shape === "diamond" ? 0 : 0.04,
        rInsIn: n.shape === "diamond" ? 0 : 0.04,
        tInsIn: n.shape === "diamond" ? 0 : 0.01,
        bInsIn: n.shape === "diamond" ? 0 : 0.01,
      }),
    );
  }

  // 4. Glued connectors and floating label pills.
  const labelShapes: string[] = [];
  for (const e of el.edges ?? []) {
    const srcNode = nodeMap.get(e.source);
    const dstNode = nodeMap.get(e.target);
    if (!srcNode || !dstNode) continue;

    const pStart = getConnectionPointIn(srcNode, e.sourceSide);
    const pEnd = getConnectionPointIn(dstNode, e.targetSide);
    const isStraight = Math.abs(pStart.x - pEnd.x) < 0.08 || Math.abs(pStart.y - pEnd.y) < 0.08;
    const isHorizontalEdge = e.sourceSide === "left" || e.sourceSide === "right";
    out.push(
      buildConnectorXml({
        id: ctx.allocShapeId(),
        name: `Edge_${e.id}`,
        x1In: pStart.x,
        y1In: pStart.y,
        x2In: pEnd.x,
        y2In: pEnd.y,
        stroke: colors.ink,
        strokePt: e.stroke === "thick" ? 2.4 : 1.5,
        dash: e.stroke === "dotted" ? "dash" : "solid",
        arrowStart: e.arrowStart,
        arrowEnd: e.arrowEnd,
        prst: isStraight ? "straightConnector1" : "bentConnector3",
        ...(!isHorizontalEdge && !isStraight ? { rot: 5400000 } : {}),
        stCxn: { id: srcNode.id, idx: sideToConnectionIndex(e.sourceSide, srcNode.shape) },
        endCxn: { id: dstNode.id, idx: sideToConnectionIndex(e.targetSide, dstNode.shape) },
      }),
    );

    if (e.label) {
      const lx =
        isHorizontalEdge && e.labelX !== undefined
          ? tx(e.labelX)
          : (pStart.x + pEnd.x) / 2 + (pEnd.x < pStart.x ? -0.32 : pEnd.x > pStart.x ? 0.32 : 0);
      const ly =
        isHorizontalEdge && e.labelY !== undefined ? ty(e.labelY) : (pStart.y + pEnd.y) / 2;
      const lines = e.label.split("\n");
      const maxLen = lines.reduce((m, s) => Math.max(m, s.length), 1);
      const lw = Math.max(0.85, maxLen * 0.095 + 0.32);
      const lh = Math.max(0.3, lines.length * 0.24 + 0.08);
      labelShapes.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `EdgeLabel_${e.id}`,
          prst: "roundRect",
          xIn: lx - lw / 2,
          yIn: ly - lh / 2,
          wIn: lw,
          hIn: lh,
          fill: colors.background,
          stroke: colors.border,
          strokePt: 0.75,
          paragraphsXml: buildTextParagraphsXml(
            lines,
            ctx.theme,
            10,
            colors.ink,
            true,
            "ctr",
            baseDir,
          ),
          anchor: "ctr",
          lInsIn: 0.04,
          rInsIn: 0.04,
          tInsIn: 0.02,
          bInsIn: 0.02,
        }),
      );
    }
  }

  out.push(...labelShapes);
  return out;
}

function renderSequenceShapes(
  el: DiagramElement,
  rect: LayoutRect,
  ctx: RenderDiagramCtx,
): string[] {
  const colors = diagramPalette(ctx.theme);
  const baseDir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const bw = Math.max(el.width, 1);
  const bh = Math.max(el.height, 1);
  const scale = Math.min(rect.w / bw, rect.h / bh, 1 / 52);
  const offX = rect.x + (rect.w - bw * scale) / 2 - el.offsetX * scale;
  const offY = rect.y + (rect.h - bh * scale) / 2 - el.offsetY * scale;
  const tx = (px: number) => offX + px * scale;
  const ty = (py: number) => offY + py * scale;

  const out: string[] = [];

  // 1. Lifelines first (behind participant boxes and arrows).
  for (const p of el.participants ?? []) {
    out.push(
      buildConnectorXml({
        id: ctx.allocShapeId(),
        name: `Lifeline_${p.id}`,
        x1In: tx(p.lifelineX),
        y1In: ty(p.lifelineY1),
        x2In: tx(p.lifelineX),
        y2In: ty(p.lifelineY2),
        stroke: colors.muted,
        strokePt: 1.15,
        dash: "dash",
      }),
    );
  }

  // 2. Participant top & mirrored bottom boxes.
  const participants = el.participants ?? [];
  for (let i = 0; i < participants.length; i += 1) {
    const p = participants[i];
    if (!p) continue;
    const cx = tx(p.x + p.w / 2);
    const wIn = Math.max(1.5, p.w * scale);
    const hIn = Math.max(0.48, p.h * scale);
    const topId = ctx.allocShapeId();
    if (i === 0) ctx.registerAnimationTarget?.(el.id, topId);
    out.push(
      shapeXml({
        id: topId,
        name: `ActorTop_${p.id}`,
        prst: "roundRect",
        xIn: cx - wIn / 2,
        yIn: ty(p.topY),
        wIn,
        hIn,
        fill: colors.primary,
        stroke: colors.ink,
        strokePt: 1.1,
        paragraphsXml: buildTextParagraphsXml(
          p.label.split("\n"),
          ctx.theme,
          12,
          colors.white,
          true,
          "ctr",
          baseDir,
        ),
        anchor: "ctr",
      }),
    );
    if (p.bottomY !== undefined) {
      out.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `ActorBottom_${p.id}`,
          prst: "roundRect",
          xIn: cx - wIn / 2,
          yIn: ty(p.bottomY),
          wIn,
          hIn,
          fill: colors.actorBottomFill,
          stroke: colors.primary,
          strokePt: 1.1,
          paragraphsXml: buildTextParagraphsXml(
            p.label.split("\n"),
            ctx.theme,
            11.5,
            colors.ink,
            true,
            "ctr",
            baseDir,
          ),
          anchor: "ctr",
        }),
      );
    }
  }

  // 3. Notes.
  for (const n of el.notes ?? []) {
    out.push(
      shapeXml({
        id: ctx.allocShapeId(),
        name: `Note_${n.id}`,
        prst: "rect",
        xIn: tx(n.x),
        yIn: ty(n.y),
        wIn: n.w * scale,
        hIn: n.h * scale,
        fill: colors.noteFill,
        stroke: colors.accent,
        strokePt: 1.15,
        paragraphsXml: buildTextParagraphsXml(
          n.lines,
          ctx.theme,
          10.5,
          colors.ink,
          false,
          "ctr",
          baseDir,
        ),
        anchor: "ctr",
      }),
    );
  }

  // 4. Messages (regular arrows + 3-segment self-message loops).
  for (const m of el.messages ?? []) {
    const stroke = m.dotted ? colors.secondary : colors.ink;
    const dash = m.dotted ? "dash" : "solid";
    if (m.selfRight !== undefined && m.selfBottom !== undefined) {
      const xStart = tx(m.startX);
      const xRight = tx(m.selfRight);
      const yTop = ty(m.y);
      const yBot = ty(m.selfBottom);
      const xStop = tx(m.stopX);
      out.push(
        buildConnectorXml({
          id: ctx.allocShapeId(),
          name: `MsgSelfTop_${m.id}`,
          x1In: xStart,
          y1In: yTop,
          x2In: xRight,
          y2In: yTop,
          stroke,
          strokePt: 1.6,
          dash,
        }),
        buildConnectorXml({
          id: ctx.allocShapeId(),
          name: `MsgSelfMid_${m.id}`,
          x1In: xRight,
          y1In: yTop,
          x2In: xRight,
          y2In: yBot,
          stroke,
          strokePt: 1.6,
          dash,
        }),
        buildConnectorXml({
          id: ctx.allocShapeId(),
          name: `MsgSelfBot_${m.id}`,
          x1In: xRight,
          y1In: yBot,
          x2In: xStop,
          y2In: yBot,
          stroke,
          strokePt: 1.6,
          dash,
          arrowEnd: true,
        }),
      );
      if (m.label) {
        const lw = Math.max(1.2, m.label.length * 0.095 + 0.35);
        const labelX = Math.min(rect.x + rect.w - lw, xRight + 0.08);
        out.push(
          shapeXml({
            id: ctx.allocShapeId(),
            name: `MsgLabel_${m.id}`,
            prst: "roundRect",
            xIn: labelX,
            yIn: (yTop + yBot) / 2 - 0.15,
            wIn: lw,
            hIn: 0.3,
            fill: colors.background,
            paragraphsXml: buildTextParagraphsXml(
              [m.label],
              ctx.theme,
              10.5,
              colors.ink,
              true,
              "ctr",
              baseDir,
            ),
            anchor: "ctr",
            lInsIn: 0.03,
            rInsIn: 0.03,
            tInsIn: 0.01,
            bInsIn: 0.01,
          }),
        );
      }
      continue;
    }

    out.push(
      buildConnectorXml({
        id: ctx.allocShapeId(),
        name: `Msg_${m.from}_${m.to}`,
        x1In: tx(m.startX),
        y1In: ty(m.y),
        x2In: tx(m.stopX),
        y2In: ty(m.y),
        stroke,
        strokePt: 1.65,
        dash,
        arrowStart: m.bidirectional,
        arrowEnd: true,
      }),
    );
    if (m.label) {
      const midX = tx((m.startX + m.stopX) / 2);
      const lw = Math.max(1.4, m.label.length * 0.095 + 0.35);
      out.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `MsgLabel_${m.id}`,
          prst: "roundRect",
          xIn: midX - lw / 2,
          yIn: ty(m.y) - 0.32,
          wIn: lw,
          hIn: 0.28,
          fill: colors.background,
          paragraphsXml: buildTextParagraphsXml(
            [m.label],
            ctx.theme,
            10.5,
            colors.ink,
            true,
            "ctr",
            baseDir,
          ),
          anchor: "ctr",
          lInsIn: 0.03,
          rInsIn: 0.03,
          tInsIn: 0.01,
          bInsIn: 0.01,
        }),
      );
    }
  }

  return out;
}

/**
 * Render a `DiagramElement` into native, editable OOXML shapes and glued `<p:cxnSp>` connectors
 * placed directly inside `<p:spTree>` so dragging any flowchart node moves its attached arrows.
 * Browser-safe: zero `node:` imports.
 */
export function renderDiagramShapes(
  el: DiagramElement,
  rect: LayoutRect,
  ctx: RenderDiagramCtx,
): string {
  const parts =
    el.diagramType === "flowchart"
      ? renderFlowchartShapes(el, rect, ctx)
      : renderSequenceShapes(el, rect, ctx);
  return parts.join("");
}
