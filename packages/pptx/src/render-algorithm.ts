import { segmentBidiRuns, stripIsolates } from "@negar/bidi";
import type {
  AlgoGraphNode,
  AlgorithmElement,
  LayoutRect,
  ResolvedDirection,
  ThemeTokens,
} from "@negar/core";
import { escapeXml, inToEmu, parseHexColor, ptToEmu, ptToHundredths } from "./xml.ts";

export interface RenderAlgoCtx {
  readonly theme: ThemeTokens;
  readonly slideDir: ResolvedDirection;
  allocShapeId(): number;
  registerAnimationTarget?(elementId: string, spid: number): void;
}

function rgb(hex: string): string {
  return parseHexColor(hex).rgb;
}

function paraXml(
  text: string,
  theme: ThemeTokens,
  sizePt: number,
  colorHex: string,
  bold: boolean,
  dir: ResolvedDirection,
): string {
  const baseLang = dir === "rtl" ? "fa-IR" : "en-US";
  const rtlAttr = dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  const sz = ptToHundredths(sizePt);
  const b = bold ? ' b="1"' : "";
  const runs = segmentBidiRuns(stripIsolates(text), baseLang)
    .filter((r) => r.text.length > 0)
    .map((r) => {
      const lf = r.lang === "fa-IR" ? theme.typography.persianFont : theme.typography.latinFont;
      return (
        `<a:r><a:rPr lang="${r.lang}" sz="${sz}"${b} dirty="0">` +
        `<a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
        `<a:latin typeface="${escapeXml(lf)}"/><a:ea typeface="${escapeXml(lf)}"/>` +
        `<a:cs typeface="${escapeXml(theme.typography.persianFont)}"/></a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`
      );
    })
    .join("");
  return `<a:p><a:pPr algn="ctr"${rtlAttr}/>${runs}<a:endParaRPr lang="${baseLang}" sz="${sz}"/></a:p>`;
}

function shapeXml(opts: {
  id: number;
  name: string;
  prst: "rect" | "roundRect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokePt?: number;
  paragraphs: string;
}): string {
  const av =
    opts.prst === "roundRect"
      ? '<a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst>'
      : "<a:avLst/>";
  const fill = opts.fill
    ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>`
    : "<a:noFill/>";
  const ln = opts.stroke
    ? `<a:ln w="${ptToEmu(opts.strokePt ?? 1.5)}"><a:solidFill><a:srgbClr val="${opts.stroke}"/></a:solidFill></a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(opts.x)}" y="${inToEmu(opts.y)}"/>` +
    `<a:ext cx="${Math.max(12700, inToEmu(opts.w))}" cy="${Math.max(12700, inToEmu(opts.h))}"/></a:xfrm>` +
    `<a:prstGeom prst="${opts.prst}">${av}</a:prstGeom>${fill}${ln}</p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="36000" rIns="36000" tIns="18000" bIns="18000" anchor="ctr">` +
    `<a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphs}</p:txBody></p:sp>`
  );
}

function edgeXml(
  id: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
): string {
  const minX = Math.min(x1, x2);
  const minY = Math.min(y1, y2);
  const cx = Math.max(0, inToEmu(Math.abs(x2 - x1)));
  const cy = Math.max(0, inToEmu(Math.abs(y2 - y1)));
  const flipH = x2 < x1 ? ' flipH="1"' : "";
  const flipV = y2 < y1 ? ' flipV="1"' : "";
  return (
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="AlgoEdge_${id}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>` +
    `<p:spPr><a:xfrm${flipH}${flipV}><a:off x="${inToEmu(minX)}" y="${inToEmu(minY)}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    `<a:prstGeom prst="straightConnector1"><a:avLst/></a:prstGeom>` +
    `<a:ln w="${ptToEmu(1.5)}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` +
    `<a:tailEnd type="triangle" w="sm" len="sm"/></a:ln></p:spPr></p:cxnSp>`
  );
}

function wrapStepGroup(id: number, name: string, rect: LayoutRect, childrenXml: string): string {
  const x = inToEmu(rect.x);
  const y = inToEmu(rect.y);
  const cx = Math.max(12700, inToEmu(rect.w));
  const cy = Math.max(12700, inToEmu(rect.h));
  return (
    `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${escapeXml(name)}"/>` +
    `<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/>` +
    `<a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>` +
    `${childrenXml}</p:grpSp>`
  );
}

/**
 * Render an `AlgorithmElement` (`mergesort` or `bfs`) as stacked opaque editable OOXML step
 * groups wired to `<p:timing>` click triggers (`${el.id}:step:${k}`). Step 0 is visible at load;
 * each click reveals the next state cleanly. Browser-safe: zero `node:` imports.
 */
export function renderAlgorithmShapes(
  el: AlgorithmElement,
  rect: LayoutRect,
  ctx: RenderAlgoCtx,
): string {
  const { theme } = ctx;
  const dark = theme.mode === "dark";
  const dir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const primary = rgb(theme.colors.primary);
  const secondary = rgb(theme.colors.secondary);
  const accent = rgb(theme.colors.accent);
  const ink = rgb(theme.colors.ink);
  const muted = rgb(theme.colors.inkMuted);
  const surface = rgb(theme.colors.surface);
  const bg = rgb(theme.colors.background);
  const border = rgb(theme.colors.border);
  const activeFill = dark ? "451A03" : "FEF3C7";
  const mergedFill = dark ? "042F2E" : "CCFBF1";

  const out: string[] = [];
  const stepRect = rect;

  if (el.algorithmType === "mergesort") {
    const steps = el.mergeSortSteps ?? [];
    for (let sIdx = 0; sIdx < steps.length; sIdx += 1) {
      const st = steps[sIdx];
      if (!st) continue;
      const children: string[] = [];
      children.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `AlgoBg_${sIdx}`,
          prst: "roundRect",
          x: stepRect.x,
          y: stepRect.y,
          w: stepRect.w,
          h: stepRect.h,
          fill: bg,
          stroke: border,
          strokePt: 1,
          paragraphs: '<a:p><a:endParaRPr lang="en-US"/></a:p>',
        }),
      );
      if (el.title) {
        children.push(
          shapeXml({
            id: ctx.allocShapeId(),
            name: `AlgoTitle_${sIdx}`,
            prst: "rect",
            x: stepRect.x + 0.2,
            y: stepRect.y + 0.14,
            w: stepRect.w - 0.4,
            h: 0.36,
            paragraphs: paraXml(el.title, theme, 14, primary, true, dir),
          }),
        );
      }
      const badge = `${sIdx + 1}/${steps.length} — ${st.label}`;
      children.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `AlgoLabel_${sIdx}`,
          prst: "rect",
          x: stepRect.x + 0.2,
          y: stepRect.y + (el.title ? 0.56 : 0.2),
          w: stepRect.w - 0.4,
          h: 0.38,
          paragraphs: paraXml(badge, theme, 12.5, ink, true, dir),
        }),
      );

      const n = st.array.length;
      const cellGap = 0.12;
      const maxCellW = Math.min(1.05, (stepRect.w - 0.8 - (n - 1) * cellGap) / Math.max(1, n));
      const totalW = n * maxCellW + (n - 1) * cellGap;
      const startX = stepRect.x + (stepRect.w - totalW) / 2;
      const cellY = stepRect.y + stepRect.h * 0.48;
      const cellH = Math.min(0.85, stepRect.h * 0.28);
      const activeSet = new Set(st.active);
      const mergedSet = new Set(st.merged);

      for (let i = 0; i < n; i += 1) {
        const cx = startX + i * (maxCellW + cellGap);
        const isMerged = mergedSet.has(i);
        const isActive = activeSet.has(i);
        children.push(
          shapeXml({
            id: ctx.allocShapeId(),
            name: `AlgoCell_${sIdx}_${i}`,
            prst: "roundRect",
            x: cx,
            y: cellY,
            w: maxCellW,
            h: cellH,
            fill: isMerged ? mergedFill : isActive ? activeFill : surface,
            stroke: isMerged ? secondary : isActive ? accent : primary,
            strokePt: isMerged || isActive ? 2.2 : 1.3,
            paragraphs: paraXml(String(st.array[i] ?? ""), theme, 16, ink, true, "ltr"),
          }),
          shapeXml({
            id: ctx.allocShapeId(),
            name: `AlgoIdx_${sIdx}_${i}`,
            prst: "rect",
            x: cx,
            y: cellY + cellH + 0.04,
            w: maxCellW,
            h: 0.22,
            paragraphs: paraXml(`[${i}]`, theme, 9.5, muted, false, "ltr"),
          }),
        );
      }

      if (sIdx === 0) {
        out.push(...children);
      } else {
        const gid = ctx.allocShapeId();
        ctx.registerAnimationTarget?.(`${el.id}:step:${sIdx}`, gid);
        out.push(wrapStepGroup(gid, `AlgoStep_${el.id}_${sIdx}`, stepRect, children.join("")));
      }
    }
    return out.join("");
  }

  // BFS graph steps
  const nodes = el.bfsNodes ?? [];
  const edges = el.bfsEdges ?? [];
  const steps = el.bfsSteps ?? [];
  const nodeById = new Map<string, AlgoGraphNode>(nodes.map((n) => [n.id, n]));
  const gx = stepRect.x + 0.3;
  const gy = stepRect.y + (el.title ? 0.92 : 0.62);
  const gw = Math.max(2, stepRect.w - 0.6);
  const gh = Math.max(1.5, stepRect.h - (el.title ? 1.65 : 1.35));
  const tx = (nx: number) => gx + (nx / 1000) * gw;
  const ty = (ny: number) => gy + (ny / 300) * gh;
  const rIn = Math.min(0.32, Math.min(gw, gh) * 0.14);

  for (let sIdx = 0; sIdx < steps.length; sIdx += 1) {
    const st = steps[sIdx];
    if (!st) continue;
    const visitedSet = new Set(st.visited);
    const queueSet = new Set(st.queue);
    const children: string[] = [];

    children.push(
      shapeXml({
        id: ctx.allocShapeId(),
        name: `BfsBg_${sIdx}`,
        prst: "roundRect",
        x: stepRect.x,
        y: stepRect.y,
        w: stepRect.w,
        h: stepRect.h,
        fill: bg,
        stroke: border,
        strokePt: 1,
        paragraphs: '<a:p><a:endParaRPr lang="en-US"/></a:p>',
      }),
    );
    if (el.title) {
      children.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `BfsTitle_${sIdx}`,
          prst: "rect",
          x: stepRect.x + 0.2,
          y: stepRect.y + 0.12,
          w: stepRect.w - 0.4,
          h: 0.34,
          paragraphs: paraXml(el.title, theme, 14, primary, true, dir),
        }),
      );
    }
    children.push(
      shapeXml({
        id: ctx.allocShapeId(),
        name: `BfsLabel_${sIdx}`,
        prst: "rect",
        x: stepRect.x + 0.2,
        y: stepRect.y + (el.title ? 0.48 : 0.16),
        w: stepRect.w - 0.4,
        h: 0.34,
        paragraphs: paraXml(
          `${sIdx + 1}/${steps.length} — ${st.label}`,
          theme,
          11.5,
          ink,
          true,
          dir,
        ),
      }),
    );

    // Edges behind nodes, clipped to circle perimeter so arrowheads remain visible.
    for (const e of edges) {
      const a = nodeById.get(e.from);
      const b = nodeById.get(e.to);
      if (!a || !b) continue;
      const x1 = tx(a.x);
      const y1 = ty(a.y);
      const x2 = tx(b.x);
      const y2 = ty(b.y);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len > rIn * 2.1) {
        const ux = dx / len;
        const uy = dy / len;
        children.push(
          edgeXml(
            ctx.allocShapeId(),
            x1 + ux * rIn,
            y1 + uy * rIn,
            x2 - ux * (rIn + 0.02),
            y2 - uy * (rIn + 0.02),
            muted,
          ),
        );
      } else {
        children.push(edgeXml(ctx.allocShapeId(), x1, y1, x2, y2, muted));
      }
    }

    for (const n of nodes) {
      const isCur = st.current === n.id;
      const isVis = visitedSet.has(n.id);
      const isQ = queueSet.has(n.id);
      const fill = isCur ? activeFill : isVis ? mergedFill : isQ ? "EDE9FE" : surface;
      const stroke = isCur ? accent : isVis ? secondary : isQ ? primary : border;
      children.push(
        shapeXml({
          id: ctx.allocShapeId(),
          name: `BfsNode_${sIdx}_${n.id}`,
          prst: "ellipse",
          x: tx(n.x) - rIn,
          y: ty(n.y) - rIn,
          w: rIn * 2,
          h: rIn * 2,
          fill,
          stroke,
          strokePt: isCur ? 2.4 : 1.6,
          paragraphs: paraXml(n.id, theme, 12.5, isCur || isVis || isQ ? ink : muted, true, "ltr"),
        }),
      );
    }

    const qText =
      dir === "rtl"
        ? `صف: [${st.queue.join("، ") || "خالی"}]  |  دیده‌شده: [${st.visited.join("، ") || "—"}]`
        : `Queue: [${st.queue.join(", ") || "empty"}]  |  Visited: [${st.visited.join(", ") || "—"}]`;
    children.push(
      shapeXml({
        id: ctx.allocShapeId(),
        name: `BfsQueue_${sIdx}`,
        prst: "roundRect",
        x: stepRect.x + 0.3,
        y: stepRect.y + stepRect.h - 0.56,
        w: stepRect.w - 0.6,
        h: 0.4,
        fill: surface,
        stroke: primary,
        strokePt: 1.1,
        paragraphs: paraXml(qText, theme, 10.5, ink, true, dir),
      }),
    );

    if (sIdx === 0) {
      out.push(...children);
    } else {
      const gid = ctx.allocShapeId();
      ctx.registerAnimationTarget?.(`${el.id}:step:${sIdx}`, gid);
      out.push(wrapStepGroup(gid, `AlgoStep_${el.id}_${sIdx}`, stepRect, children.join("")));
    }
  }

  return out.join("");
}
