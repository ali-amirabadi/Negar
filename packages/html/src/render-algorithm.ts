import type { AlgoGraphNode, AlgorithmElement, ResolvedDirection, ThemeTokens } from "@negar/core";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Render an `AlgorithmElement` (`mergesort` or `bfs`) into layered offline inline `<svg>` step
 * frames matching PPTX click groups (`data-anim-id="${el.id}:step:${sIdx}"`) so Space/Arrow
 * navigation and `--pdf-steps` mirror PowerPoint exactly. Zero external requests.
 */
export function renderAlgorithmHtml(
  el: AlgorithmElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const c = theme.colors;
  const dark = theme.mode === "dark";
  const dir: ResolvedDirection = el.dir === "auto" ? slideDir : el.dir;
  const font = dir === "rtl" ? theme.typography.persianFont : theme.typography.latinFont;
  const activeFill = dark ? "#451A03" : "#FEF3C7";
  const mergedFill = dark ? "#042F2E" : "#CCFBF1";
  const svgW = 860;
  const svgH = 380;

  const layers: string[] = [];

  if (el.algorithmType === "mergesort") {
    const steps = el.mergeSortSteps ?? [];
    for (let sIdx = 0; sIdx < steps.length; sIdx += 1) {
      const st = steps[sIdx];
      if (!st) continue;
      const animAttr =
        sIdx > 0 && animatedIds.has(`${el.id}:step:${sIdx}`)
          ? ` data-anim-id="${esc(`${el.id}:step:${sIdx}`)}" data-anim-state="hidden"`
          : "";
      const n = st.array.length;
      const gap = 12;
      const cellW = Math.min(82, (svgW - 100 - (n - 1) * gap) / Math.max(1, n));
      const totalW = n * cellW + (n - 1) * gap;
      const startX = (svgW - totalW) / 2;
      const activeSet = new Set(st.active);
      const mergedSet = new Set(st.merged);
      const cells = st.array
        .map((v, i) => {
          const cx = startX + i * (cellW + gap);
          const isM = mergedSet.has(i);
          const isA = activeSet.has(i);
          const fill = isM ? mergedFill : isA ? activeFill : c.surface;
          const stroke = isM ? c.secondary : isA ? c.accent : c.primary;
          return (
            `<rect x="${cx.toFixed(1)}" y="160" width="${cellW.toFixed(1)}" height="78" rx="10" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${isM || isA ? 3 : 1.6}"/>` +
            `<text x="${(cx + cellW / 2).toFixed(1)}" y="206" text-anchor="middle" font-family="Courier New, monospace" font-size="22" font-weight="700" fill="${esc(c.ink)}">${esc(String(v))}</text>` +
            `<text x="${(cx + cellW / 2).toFixed(1)}" y="260" text-anchor="middle" font-family="Courier New, monospace" font-size="12" fill="${esc(c.inkMuted)}">[${i}]</text>`
          );
        })
        .join("");
      const titleSvg = el.title
        ? `<text x="${svgW / 2}" y="44" text-anchor="middle" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="18" font-weight="700" fill="${esc(c.primary)}">${esc(el.title)}</text>`
        : "";
      const stepLabel = `${sIdx + 1}/${steps.length} — ${st.label}`;
      layers.push(
        `<div class="negar-algo-step"${animAttr} style="position:absolute;inset:0;background:${esc(c.background)};border:1px solid ${esc(c.border)};border-radius:10px;">` +
          `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">` +
          `${titleSvg}<text x="${svgW / 2}" y="${el.title ? 88 : 66}" text-anchor="middle" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="16" font-weight="700" fill="${esc(c.ink)}">${esc(stepLabel)}</text>${cells}</svg></div>`,
      );
    }
  } else {
    const nodes = el.bfsNodes ?? [];
    const edges = el.bfsEdges ?? [];
    const steps = el.bfsSteps ?? [];
    const nodeMap = new Map<string, AlgoGraphNode>(nodes.map((n) => [n.id, n]));
    const markerId = `negar-bfs-${el.id}`;
    const tx = (x: number) => 40 + (x / 1000) * (svgW - 80);
    const ty = (y: number) => (el.title ? 96 : 70) + (y / 300) * (svgH - (el.title ? 168 : 142));

    for (let sIdx = 0; sIdx < steps.length; sIdx += 1) {
      const st = steps[sIdx];
      if (!st) continue;
      const animAttr =
        sIdx > 0 && animatedIds.has(`${el.id}:step:${sIdx}`)
          ? ` data-anim-id="${esc(`${el.id}:step:${sIdx}`)}" data-anim-state="hidden"`
          : "";
      const visSet = new Set(st.visited);
      const qSet = new Set(st.queue);
      const defs = `<defs><marker id="${esc(`${markerId}-${sIdx}`)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${esc(c.inkMuted)}"/></marker></defs>`;
      const r = 24;
      const edgeSvg = edges
        .map((e) => {
          const a = nodeMap.get(e.from);
          const b = nodeMap.get(e.to);
          if (!a || !b) return "";
          const x1 = tx(a.x);
          const y1 = ty(a.y);
          const x2 = tx(b.x);
          const y2 = ty(b.y);
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len = Math.hypot(dx, dy);
          const sx = len > r * 2.1 ? x1 + (dx / len) * r : x1;
          const sy = len > r * 2.1 ? y1 + (dy / len) * r : y1;
          const ex = len > r * 2.1 ? x2 - (dx / len) * (r + 2) : x2;
          const ey = len > r * 2.1 ? y2 - (dy / len) * (r + 2) : y2;
          return `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${esc(c.inkMuted)}" stroke-width="2" marker-end="url(#${esc(`${markerId}-${sIdx}`)})"/>`;
        })
        .join("");
      const nodeSvg = nodes
        .map((n) => {
          const isCur = st.current === n.id;
          const isVis = visSet.has(n.id);
          const isQ = qSet.has(n.id);
          const fill = isCur ? activeFill : isVis ? mergedFill : isQ ? "#EDE9FE" : c.surface;
          const stroke = isCur ? c.accent : isVis ? c.secondary : isQ ? c.primary : c.border;
          return (
            `<circle cx="${tx(n.x).toFixed(1)}" cy="${ty(n.y).toFixed(1)}" r="24" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${isCur ? 3.2 : 2}"/>` +
            `<text x="${tx(n.x).toFixed(1)}" y="${(ty(n.y) + 5).toFixed(1)}" text-anchor="middle" font-family="Courier New, monospace" font-size="16" font-weight="700" fill="${esc(isCur || isVis || isQ ? c.ink : c.inkMuted)}">${esc(n.id)}</text>`
          );
        })
        .join("");
      const titleSvg = el.title
        ? `<text x="${svgW / 2}" y="34" text-anchor="middle" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="17" font-weight="700" fill="${esc(c.primary)}">${esc(el.title)}</text>`
        : "";
      const qStr =
        dir === "rtl"
          ? `صف: [${st.queue.join("، ") || "خالی"}]  |  دیده‌شده: [${st.visited.join("، ") || "—"}]`
          : `Queue: [${st.queue.join(", ") || "empty"}]  |  Visited: [${st.visited.join(", ") || "—"}]`;
      layers.push(
        `<div class="negar-algo-step"${animAttr} style="position:absolute;inset:0;background:${esc(c.background)};border:1px solid ${esc(c.border)};border-radius:10px;">` +
          `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">` +
          `${defs}${titleSvg}<text x="${svgW / 2}" y="${el.title ? 64 : 44}" text-anchor="middle" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="15" font-weight="700" fill="${esc(c.ink)}">${esc(`${sIdx + 1}/${steps.length} — ${st.label}`)}</text>` +
          `${edgeSvg}${nodeSvg}` +
          `<rect x="60" y="${svgH - 54}" width="${svgW - 120}" height="38" rx="8" fill="${esc(c.surface)}" stroke="${esc(c.primary)}" stroke-width="1.4"/>` +
          `<text x="${svgW / 2}" y="${svgH - 30}" text-anchor="middle" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="14" font-weight="700" fill="${esc(c.ink)}">${esc(qStr)}</text></svg></div>`,
      );
    }
  }

  return `<div class="negar-algorithm" data-algo="${esc(el.algorithmType)}" dir="${dir}" style="position:relative;width:100%;height:100%;">${layers.join("")}</div>`;
}
