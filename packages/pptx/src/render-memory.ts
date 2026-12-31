import { segmentBidiRuns, stripIsolates } from "@negar/bidi";
import type { LayoutRect, MemoryElement, ResolvedDirection, ThemeTokens } from "@negar/core";
import { escapeXml, inToEmu, parseHexColor, ptToEmu, ptToHundredths } from "./xml.ts";

export interface RenderMemoryCtx {
  readonly theme: ThemeTokens;
  readonly slideDir: ResolvedDirection;
  allocShapeId(): number;
  registerAnimationTarget?(elementId: string, spid: number): void;
}

function rgb(hex: string): string {
  return parseHexColor(hex).rgb;
}

function textParaXml(
  text: string,
  theme: ThemeTokens,
  sizePt: number,
  colorHex: string,
  bold: boolean,
  align: "ctr" | "r" | "l",
  dir: ResolvedDirection,
): string {
  const baseLang = dir === "rtl" ? "fa-IR" : "en-US";
  const rtlAttr = dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  const sz = ptToHundredths(sizePt);
  const b = bold ? ' b="1"' : "";
  const runs = segmentBidiRuns(stripIsolates(text), baseLang)
    .filter((r) => r.text.length > 0)
    .map((r) => {
      const latinFont =
        r.lang === "fa-IR" ? theme.typography.persianFont : theme.typography.latinFont;
      return (
        `<a:r><a:rPr lang="${r.lang}" sz="${sz}"${b} dirty="0">` +
        `<a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
        `<a:latin typeface="${escapeXml(latinFont)}"/>` +
        `<a:ea typeface="${escapeXml(latinFont)}"/>` +
        `<a:cs typeface="${escapeXml(theme.typography.persianFont)}"/>` +
        `</a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`
      );
    })
    .join("");
  return `<a:p><a:pPr algn="${align}"${rtlAttr}/>${runs}<a:endParaRPr lang="${baseLang}" sz="${sz}"/></a:p>`;
}

function boxXml(opts: {
  id: number;
  name: string;
  prst: "rect" | "roundRect";
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokePt?: number;
  dash?: boolean;
  paragraphs: string;
  anchor?: "t" | "ctr";
}): string {
  const av =
    opts.prst === "roundRect"
      ? '<a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst>'
      : "<a:avLst/>";
  const fill = opts.fill
    ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>`
    : "<a:noFill/>";
  const dash = opts.dash ? '<a:prstDash val="dash"/>' : "";
  const ln = opts.stroke
    ? `<a:ln w="${ptToEmu(opts.strokePt ?? 1.25)}"><a:solidFill><a:srgbClr val="${opts.stroke}"/></a:solidFill>${dash}</a:ln>`
    : "<a:ln><a:noFill/></a:ln>";
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(opts.x)}" y="${inToEmu(opts.y)}"/>` +
    `<a:ext cx="${Math.max(12700, inToEmu(opts.w))}" cy="${Math.max(12700, inToEmu(opts.h))}"/></a:xfrm>` +
    `<a:prstGeom prst="${opts.prst}">${av}</a:prstGeom>${fill}${ln}</p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="54000" rIns="54000" tIns="27000" bIns="27000" anchor="${opts.anchor ?? "ctr"}">` +
    `<a:noAutofit/></a:bodyPr><a:lstStyle/>${opts.paragraphs}</p:txBody></p:sp>`
  );
}

function ptrConnectorXml(opts: {
  id: number;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  stId: number;
  stIdx: number;
  endId: number;
  endIdx: number;
}): string {
  const minX = Math.min(opts.x1, opts.x2);
  const minY = Math.min(opts.y1, opts.y2);
  const cx = Math.max(0, inToEmu(Math.abs(opts.x2 - opts.x1)));
  const cy = Math.max(0, inToEmu(Math.abs(opts.y2 - opts.y1)));
  const flipH = opts.x2 < opts.x1 ? ' flipH="1"' : "";
  const flipV = opts.y2 < opts.y1 ? ' flipV="1"' : "";
  const prst = Math.abs(opts.y2 - opts.y1) < 0.08 ? "straightConnector1" : "bentConnector3";
  return (
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${opts.id}" name="${escapeXml(opts.name)}"/>` +
    `<p:cNvCxnSpPr><a:stCxn id="${opts.stId}" idx="${opts.stIdx}"/><a:endCxn id="${opts.endId}" idx="${opts.endIdx}"/></p:cNvCxnSpPr>` +
    `<p:nvPr/></p:nvCxnSpPr>` +
    `<p:spPr><a:xfrm${flipH}${flipV}><a:off x="${inToEmu(minX)}" y="${inToEmu(minY)}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    `<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>` +
    `<a:ln w="${ptToEmu(2)}"><a:solidFill><a:srgbClr val="${opts.color}"/></a:solidFill>` +
    `<a:tailEnd type="triangle" w="med" len="med"/></a:ln></p:spPr></p:cxnSp>`
  );
}

/**
 * Render a `MemoryElement` as native editable OOXML Stack/Heap cards, indexed array cells,
 * and glued `<p:cxnSp>` pointer connectors. Browser-safe: zero `node:` imports.
 */
export function renderMemoryShapes(
  el: MemoryElement,
  rect: LayoutRect,
  ctx: RenderMemoryCtx,
): string {
  const { theme } = ctx;
  const dark = theme.mode === "dark";
  const dir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const isRtl = dir === "rtl";
  const primary = rgb(theme.colors.primary);
  const secondary = rgb(theme.colors.secondary);
  const accent = rgb(theme.colors.accent);
  const ink = rgb(theme.colors.ink);
  const muted = rgb(theme.colors.inkMuted);
  const surface = rgb(theme.colors.surface);
  const surfaceAlt = rgb(theme.colors.surfaceAlt);
  const border = rgb(theme.colors.border);
  const hlFill = dark ? "451A03" : "FEF3C7";

  const parts: string[] = [];
  let topY = rect.y;
  if (el.title) {
    const titleId = ctx.allocShapeId();
    ctx.registerAnimationTarget?.(el.id, titleId);
    parts.push(
      boxXml({
        id: titleId,
        name: `MemTitle_${el.id}`,
        prst: "rect",
        x: rect.x,
        y: topY,
        w: rect.w,
        h: 0.42,
        paragraphs: textParaXml(el.title, theme, 15, ink, true, "ctr", dir),
      }),
    );
    topY += 0.5;
  }

  const areaH = Math.max(1.8, rect.y + rect.h - topY);
  const gapW = Math.min(1.3, rect.w * 0.14);
  const stackW = Math.min(3.4, (rect.w - gapW) * 0.34);
  const heapW = rect.w - stackW - gapW;
  // Mirror Stack/Heap side in RTL decks (Stack on right, Heap on left).
  const stackX = isRtl ? rect.x + rect.w - stackW : rect.x;
  const heapX = isRtl ? rect.x : rect.x + stackW + gapW;

  // Stack panel
  const stackPanelId = ctx.allocShapeId();
  if (!el.title) ctx.registerAnimationTarget?.(el.id, stackPanelId);
  parts.push(
    boxXml({
      id: stackPanelId,
      name: `MemStack_${el.id}`,
      prst: "roundRect",
      x: stackX,
      y: topY,
      w: stackW,
      h: areaH,
      fill: surfaceAlt,
      stroke: primary,
      strokePt: 1.5,
      paragraphs: textParaXml(
        isFaDir(dir) ? "پشته (Stack)" : "Stack",
        theme,
        12.5,
        primary,
        true,
        "ctr",
        dir,
      ),
      anchor: "t",
    }),
  );

  // Heap panel
  parts.push(
    boxXml({
      id: ctx.allocShapeId(),
      name: `MemHeap_${el.id}`,
      prst: "roundRect",
      x: heapX,
      y: topY,
      w: heapW,
      h: areaH,
      fill: surface,
      stroke: secondary,
      strokePt: 1.5,
      dash: true,
      paragraphs: textParaXml(
        isFaDir(dir) ? "هیپ (Heap)" : "Heap",
        theme,
        12.5,
        secondary,
        true,
        "ctr",
        dir,
      ),
      anchor: "t",
    }),
  );

  const innerTop = topY + 0.5;
  const innerH = Math.max(1.0, areaH - 0.65);

  // Emit stack frames and track pointer anchor boxes.
  const stackRefs = new Map<string, { id: number; x: number; y: number; w: number; h: number }>();
  const sCount = Math.max(1, el.stack.length);
  const sRowH = Math.min(0.62, (innerH - (sCount - 1) * 0.1) / sCount);
  for (let i = 0; i < el.stack.length; i += 1) {
    const entry = el.stack[i];
    if (!entry) continue;
    const fx = stackX + 0.18;
    const fw = Math.max(0.8, stackW - 0.36);
    const fy = innerTop + i * (sRowH + 0.1);
    const fid = ctx.allocShapeId();
    stackRefs.set(`${i}:${entry.name}`, { id: fid, x: fx, y: fy, w: fw, h: sRowH });
    parts.push(
      boxXml({
        id: fid,
        name: `StackFrame_${entry.name}`,
        prst: "roundRect",
        x: fx,
        y: fy,
        w: fw,
        h: sRowH,
        fill: surface,
        stroke: entry.ptrTarget ? accent : border,
        strokePt: entry.ptrTarget ? 1.8 : 1.1,
        paragraphs: textParaXml(
          `${entry.name} = ${entry.value}`,
          theme,
          11.5,
          ink,
          true,
          "ctr",
          "ltr",
        ),
      }),
    );
  }

  // Emit heap objects and indexed cells.
  const heapAnchors = new Map<string, { id: number; x: number; y: number; w: number; h: number }>();
  const hCount = Math.max(1, el.heap.length);
  const hRowGap = 0.28;
  const hObjH = Math.min(1.15, Math.max(0.75, (innerH - (hCount - 1) * hRowGap) / hCount));
  for (let i = 0; i < el.heap.length; i += 1) {
    const obj = el.heap[i];
    if (!obj) continue;
    const ox = heapX + 0.24;
    const ow = Math.max(1.2, heapW - 0.48);
    const oy = innerTop + i * (hObjH + hRowGap);
    const labelH = obj.label ? 0.26 : 0;
    const cellY = oy + labelH;
    const cellH = Math.max(0.42, hObjH - labelH - 0.18);
    const cellCount = Math.max(1, obj.cells.length);
    const cellW = ow / cellCount;
    const hlSet = new Set(obj.highlight ?? []);

    if (obj.label) {
      parts.push(
        boxXml({
          id: ctx.allocShapeId(),
          name: `HeapLabel_${obj.id}`,
          prst: "rect",
          x: ox,
          y: oy - 0.04,
          w: ow,
          h: 0.28,
          paragraphs: textParaXml(
            `${obj.label} (${obj.id})`,
            theme,
            10.5,
            muted,
            true,
            isRtl ? "r" : "l",
            dir,
          ),
        }),
      );
    }

    for (let c = 0; c < obj.cells.length; c += 1) {
      const val = obj.cells[c] ?? "";
      const cx = ox + c * cellW;
      const cid = ctx.allocShapeId();
      if (c === 0) heapAnchors.set(obj.id, { id: cid, x: cx, y: cellY, w: cellW, h: cellH });
      if (c === obj.cells.length - 1 && isRtl) {
        heapAnchors.set(obj.id, { id: cid, x: cx, y: cellY, w: cellW, h: cellH });
      }
      const isHl = hlSet.has(c);
      parts.push(
        boxXml({
          id: cid,
          name: `HeapCell_${obj.id}_${c}`,
          prst: "rect",
          x: cx,
          y: cellY,
          w: cellW,
          h: cellH,
          fill: isHl ? hlFill : surface,
          stroke: isHl ? accent : secondary,
          strokePt: isHl ? 2 : 1.25,
          paragraphs: textParaXml(val, theme, 12, ink, true, "ctr", "ltr"),
        }),
      );
      parts.push(
        boxXml({
          id: ctx.allocShapeId(),
          name: `HeapIdx_${obj.id}_${c}`,
          prst: "rect",
          x: cx,
          y: cellY + cellH,
          w: cellW,
          h: 0.2,
          paragraphs: textParaXml(`[${c}]`, theme, 8.5, muted, false, "ctr", "ltr"),
        }),
      );
    }
  }

  // Emit pointer connectors AFTER cells so arrowheads remain unclipped.
  for (let i = 0; i < el.stack.length; i += 1) {
    const entry = el.stack[i];
    if (!entry?.ptrTarget) continue;
    const sBox = stackRefs.get(`${i}:${entry.name}`);
    const hBox = heapAnchors.get(entry.ptrTarget);
    if (!sBox || !hBox) continue;
    const x1 = isRtl ? sBox.x : sBox.x + sBox.w;
    const y1 = sBox.y + sBox.h / 2;
    const x2 = isRtl ? hBox.x + hBox.w : hBox.x;
    const y2 = hBox.y + hBox.h / 2;
    parts.push(
      ptrConnectorXml({
        id: ctx.allocShapeId(),
        name: `Ptr_${entry.name}_${entry.ptrTarget}`,
        x1,
        y1,
        x2,
        y2,
        color: accent,
        stId: sBox.id,
        stIdx: isRtl ? 1 : 3,
        endId: hBox.id,
        endIdx: isRtl ? 3 : 1,
      }),
    );
  }

  return parts.join("");
}

function isFaDir(dir: ResolvedDirection): boolean {
  return dir === "rtl";
}
