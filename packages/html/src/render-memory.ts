import type { MemoryElement, ResolvedDirection, ThemeTokens } from "@negar/core";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Render a `MemoryElement` into an offline inline `<svg>` matching PPTX Stack/Heap layout
 * and pointer arrows. Zero network requests, strictly XML-escaped.
 */
export function renderMemoryHtml(
  el: MemoryElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const c = theme.colors;
  const dark = theme.mode === "dark";
  const dir: ResolvedDirection = el.dir === "auto" ? slideDir : el.dir;
  const isRtl = dir === "rtl";
  const font = isRtl ? theme.typography.persianFont : theme.typography.latinFont;
  const animAttr = animatedIds.has(el.id)
    ? ` data-anim-id="${esc(el.id)}" data-anim-state="hidden"`
    : "";
  const hlFill = dark ? "#451A03" : "#FEF3C7";

  const svgW = 860;
  const svgH = 380;
  const topY = el.title ? 46 : 16;
  const areaH = svgH - topY - 16;
  const gapW = 90;
  const stackW = 240;
  const heapW = svgW - stackW - gapW - 32;
  const stackX = isRtl ? svgW - 16 - stackW : 16;
  const heapX = isRtl ? 16 : 16 + stackW + gapW;
  const markerId = `negar-ptr-${el.id}`;

  const parts: string[] = [
    `<defs><marker id="${esc(markerId)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${esc(c.accent)}"/></marker></defs>`,
  ];
  if (el.title) {
    parts.push(
      `<text x="${svgW / 2}" y="28" text-anchor="middle" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="16" font-weight="700" fill="${esc(c.ink)}">${esc(el.title)}</text>`,
    );
  }

  parts.push(
    `<rect x="${stackX}" y="${topY}" width="${stackW}" height="${areaH}" rx="10" fill="${esc(c.surfaceAlt)}" stroke="${esc(c.primary)}" stroke-width="1.8"/>`,
    `<text x="${stackX + stackW / 2}" y="${topY + 24}" text-anchor="middle" font-family="${esc(font)}, sans-serif" font-size="13" font-weight="700" fill="${esc(c.primary)}">${isRtl ? "پشته (Stack)" : "Stack"}</text>`,
    `<rect x="${heapX}" y="${topY}" width="${heapW}" height="${areaH}" rx="10" fill="${esc(c.surface)}" stroke="${esc(c.secondary)}" stroke-width="1.8" stroke-dasharray="6 4"/>`,
    `<text x="${heapX + heapW / 2}" y="${topY + 24}" text-anchor="middle" font-family="${esc(font)}, sans-serif" font-size="13" font-weight="700" fill="${esc(c.secondary)}">${isRtl ? "هیپ (Heap)" : "Heap"}</text>`,
  );

  const innerTop = topY + 42;
  const innerH = areaH - 56;
  const sRefs = new Map<string, { x: number; y: number; w: number; h: number }>();
  const sCount = Math.max(1, el.stack.length);
  const sRowH = Math.min(48, (innerH - (sCount - 1) * 10) / sCount);
  for (let i = 0; i < el.stack.length; i += 1) {
    const entry = el.stack[i];
    if (!entry) continue;
    const fx = stackX + 14;
    const fw = stackW - 28;
    const fy = innerTop + i * (sRowH + 10);
    sRefs.set(`${i}:${entry.name}`, { x: fx, y: fy, w: fw, h: sRowH });
    const stroke = entry.ptrTarget ? c.accent : c.border;
    parts.push(
      `<rect x="${fx}" y="${fy.toFixed(1)}" width="${fw}" height="${sRowH.toFixed(1)}" rx="7" fill="${esc(c.surface)}" stroke="${esc(stroke)}" stroke-width="${entry.ptrTarget ? 2.2 : 1.2}"/>`,
      `<text x="${fx + fw / 2}" y="${(fy + sRowH / 2 + 4).toFixed(1)}" text-anchor="middle" font-family="Courier New, monospace" font-size="13" font-weight="700" fill="${esc(c.ink)}">${esc(`${entry.name} = ${entry.value}`)}</text>`,
    );
  }

  const hAnchors = new Map<string, { x: number; y: number; w: number; h: number }>();
  const hCount = Math.max(1, el.heap.length);
  const hObjH = Math.min(92, Math.max(66, (innerH - (hCount - 1) * 18) / hCount));
  for (let i = 0; i < el.heap.length; i += 1) {
    const obj = el.heap[i];
    if (!obj) continue;
    const ox = heapX + 18;
    const ow = heapW - 36;
    const oy = innerTop + i * (hObjH + 18);
    const labelH = obj.label ? 20 : 0;
    if (obj.label) {
      parts.push(
        `<text x="${isRtl ? ox + ow : ox}" y="${(oy + 12).toFixed(1)}" text-anchor="${isRtl ? "end" : "start"}" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="12" font-weight="700" fill="${esc(c.inkMuted)}">${esc(`${obj.label} (${obj.id})`)}</text>`,
      );
    }
    const cellY = oy + labelH;
    const cellH = Math.max(36, hObjH - labelH - 18);
    const cellW = ow / Math.max(1, obj.cells.length);
    const hlSet = new Set(obj.highlight ?? []);
    for (let k = 0; k < obj.cells.length; k += 1) {
      const cx = ox + k * cellW;
      const isHl = hlSet.has(k);
      if (k === 0 && !isRtl) hAnchors.set(obj.id, { x: cx, y: cellY, w: cellW, h: cellH });
      if (k === obj.cells.length - 1 && isRtl)
        hAnchors.set(obj.id, { x: cx, y: cellY, w: cellW, h: cellH });
      parts.push(
        `<rect x="${cx.toFixed(1)}" y="${cellY.toFixed(1)}" width="${cellW.toFixed(1)}" height="${cellH.toFixed(1)}" fill="${esc(isHl ? hlFill : c.surface)}" stroke="${esc(isHl ? c.accent : c.secondary)}" stroke-width="${isHl ? 2.4 : 1.4}"/>`,
        `<text x="${(cx + cellW / 2).toFixed(1)}" y="${(cellY + cellH / 2 + 5).toFixed(1)}" text-anchor="middle" font-family="Courier New, monospace" font-size="14" font-weight="700" fill="${esc(c.ink)}">${esc(obj.cells[k] ?? "")}</text>`,
        `<text x="${(cx + cellW / 2).toFixed(1)}" y="${(cellY + cellH + 14).toFixed(1)}" text-anchor="middle" font-family="Courier New, monospace" font-size="10" fill="${esc(c.inkMuted)}">[${k}]</text>`,
      );
    }
  }

  for (let i = 0; i < el.stack.length; i += 1) {
    const entry = el.stack[i];
    if (!entry?.ptrTarget) continue;
    const sb = sRefs.get(`${i}:${entry.name}`);
    const hb = hAnchors.get(entry.ptrTarget);
    if (!sb || !hb) continue;
    const x1 = isRtl ? sb.x : sb.x + sb.w;
    const y1 = sb.y + sb.h / 2;
    const x2 = isRtl ? hb.x + hb.w : hb.x;
    const y2 = hb.y + hb.h / 2;
    const midX = (x1 + x2) / 2;
    parts.push(
      `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${midX.toFixed(1)} ${y1.toFixed(1)}, ${midX.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${esc(c.accent)}" stroke-width="2.4" marker-end="url(#${esc(markerId)})"/>`,
    );
  }

  return (
    `<div class="negar-memory" dir="${dir}"${animAttr} style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;">` +
    `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(el.title ?? "memory diagram")}" xmlns="http://www.w3.org/2000/svg">` +
    `${parts.join("")}</svg></div>`
  );
}
