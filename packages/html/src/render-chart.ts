import type { ChartElement, ResolvedDirection, ThemeTokens } from "@negar/core";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getPalette(theme: ThemeTokens): string[] {
  const c = theme.colors;
  return [c.primary, c.secondary, c.accent, "#0EA5E9", "#EC4899", "#10B981", "#F97316", "#6366F1"];
}

function niceMax(values: readonly number[]): number {
  const rawMax = Math.max(0, ...values);
  if (rawMax === 0) return 10;
  const exp = Math.floor(Math.log10(rawMax));
  const pow = 10 ** exp;
  const frac = rawMax / pow;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10;
  return nice * pow;
}

function niceMin(values: readonly number[]): number {
  const rawMin = Math.min(0, ...values);
  if (rawMin >= 0) return 0;
  return -niceMax([Math.abs(rawMin)]);
}

function formatTick(value: number): string {
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Render a theme-matched, offline inline SVG chart directly from the Deck IR `ChartElement`.
 * Zero external requests, zero scripts, all user labels strictly XML-escaped.
 */
export function renderChartHtml(
  el: ChartElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const palette = getPalette(theme);
  const c = theme.colors;
  const animAttr = animatedIds.has(el.id) ? ` data-negar-anim="${esc(el.id)}"` : "";
  const svgW = 800;
  const svgH = 420;
  const titleOffset = el.title ? 46 : 16;
  const showLegend = el.chartType === "pie" || el.series.length > 1;
  const legendOffset = showLegend ? 46 : 12;
  const font = slideDir === "rtl" ? theme.typography.persianFont : theme.typography.latinFont;

  const titleSvg = el.title
    ? `<text x="${svgW / 2}" y="30" text-anchor="middle" direction="${slideDir}" font-family="${esc(font)}, sans-serif" font-size="19" font-weight="700" fill="${esc(c.ink)}">${esc(el.title)}</text>`
    : "";

  let plotSvg = "";
  let legendItems: { label: string; color: string }[] = [];

  if (el.chartType === "pie") {
    const s = el.series[0];
    const total = s ? s.values.reduce((sum, v) => sum + Math.max(0, v), 0) : 0;
    const cx = svgW / 2;
    const cy = titleOffset + (svgH - titleOffset - legendOffset) / 2;
    const r = Math.max(40, Math.min(svgW * 0.28, (svgH - titleOffset - legendOffset) * 0.44));
    let startAngle = -Math.PI / 2;

    const slices: string[] = [];
    for (let i = 0; i < el.categories.length; i += 1) {
      const val = Math.max(0, s?.values[i] ?? 0);
      const frac = total > 0 ? val / total : 1 / el.categories.length;
      const sweep = frac * Math.PI * 2;
      const endAngle = startAngle + sweep;
      const color = palette[i % palette.length] ?? "#6D4AFF";
      const label = el.categories[i] ?? "";
      legendItems.push({ label: `${label} (${Math.round(frac * 100)}%)`, color });

      if (frac >= 0.9999) {
        slices.push(
          `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${esc(color)}" stroke="${esc(c.surface)}" stroke-width="2"/>`,
        );
      } else if (frac > 0) {
        const x1 = cx + r * Math.cos(startAngle);
        const y1 = cy + r * Math.sin(startAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);
        const largeArc = sweep > Math.PI ? 1 : 0;
        const d = `M ${cx.toFixed(2)} ${cy.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
        slices.push(
          `<path d="${d}" fill="${esc(color)}" stroke="${esc(c.surface)}" stroke-width="2"/>`,
        );
      }
      if (frac >= 0.06) {
        const midAngle = startAngle + sweep / 2;
        const lx = cx + r * 0.65 * Math.cos(midAngle);
        const ly = cy + r * 0.65 * Math.sin(midAngle);
        slices.push(
          `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${esc(font)}, sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">${Math.round(frac * 100)}%</text>`,
        );
      }
      startAngle = endAngle;
    }
    plotSvg = slices.join("");
  } else {
    const padL = slideDir === "rtl" ? 36 : 64;
    const padR = slideDir === "rtl" ? 64 : 36;
    const plotX = padL;
    const plotY = titleOffset + 12;
    const plotW = svgW - padL - padR;
    const plotH = Math.max(80, svgH - plotY - legendOffset - 36);
    const allVals = el.series.flatMap((s) => s.values);
    const yMin = niceMin(allVals);
    const yMax = niceMax(allVals);
    const span = Math.max(1e-6, yMax - yMin);
    const yToPx = (v: number): number => plotY + plotH - ((v - yMin) / span) * plotH;
    const ticks = 4;

    const gridLines: string[] = [];
    for (let t = 0; t <= ticks; t += 1) {
      const val = yMin + (span * t) / ticks;
      const py = yToPx(val);
      gridLines.push(
        `<line x1="${plotX}" y1="${py.toFixed(1)}" x2="${plotX + plotW}" y2="${py.toFixed(1)}" stroke="${esc(c.border)}" stroke-width="1"/>`,
      );
      const tx = slideDir === "rtl" ? plotX + plotW + 10 : plotX - 10;
      const anchor = slideDir === "rtl" ? "start" : "end";
      gridLines.push(
        `<text x="${tx}" y="${(py + 4).toFixed(1)}" text-anchor="${anchor}" font-family="${esc(font)}, sans-serif" font-size="12" fill="${esc(c.inkMuted)}">${esc(formatTick(val))}</text>`,
      );
    }

    const catCount = el.categories.length;
    const slotW = plotW / Math.max(1, catCount);
    const catX = (idx: number): number => {
      const visualIdx = slideDir === "rtl" ? catCount - 1 - idx : idx;
      return plotX + slotW * (visualIdx + 0.5);
    };

    const catLabels = el.categories
      .map(
        (cat, idx) =>
          `<text x="${catX(idx).toFixed(1)}" y="${(plotY + plotH + 22).toFixed(1)}" text-anchor="middle" direction="${slideDir}" font-family="${esc(font)}, sans-serif" font-size="13" fill="${esc(c.inkMuted)}">${esc(cat)}</text>`,
      )
      .join("");

    const zeroY = yToPx(0);
    let dataSvg = "";
    if (el.chartType === "bar") {
      const seriesCount = el.series.length;
      const groupW = Math.min(slotW * 0.72, 110);
      const barW = Math.max(8, (groupW - (seriesCount - 1) * 4) / seriesCount);
      const bars: string[] = [];
      for (let sIdx = 0; sIdx < seriesCount; sIdx += 1) {
        const s = el.series[sIdx];
        if (!s) continue;
        const color = s.color ?? palette[sIdx % palette.length] ?? "#6D4AFF";
        legendItems.push({ label: s.name, color });
        for (let i = 0; i < catCount; i += 1) {
          const val = s.values[i] ?? 0;
          const cx = catX(i);
          const groupLeft = cx - groupW / 2;
          const visualSIdx = slideDir === "rtl" ? seriesCount - 1 - sIdx : sIdx;
          const bx = groupLeft + visualSIdx * (barW + 4);
          const topY = Math.min(yToPx(val), zeroY);
          const h = Math.max(1, Math.abs(yToPx(val) - zeroY));
          bars.push(
            `<rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${esc(color)}"/>`,
          );
        }
      }
      dataSvg = bars.join("");
    } else {
      const lines: string[] = [];
      for (let sIdx = 0; sIdx < el.series.length; sIdx += 1) {
        const s = el.series[sIdx];
        if (!s) continue;
        const color = s.color ?? palette[sIdx % palette.length] ?? "#6D4AFF";
        legendItems.push({ label: s.name, color });
        const pts = el.categories.map((_, i) => ({
          x: catX(i),
          y: yToPx(s.values[i] ?? 0),
        }));
        const pathD = pts
          .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(" ");
        lines.push(
          `<path d="${pathD}" fill="none" stroke="${esc(color)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
        );
        for (const p of pts) {
          lines.push(
            `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="${esc(color)}" stroke="${esc(c.surface)}" stroke-width="1.5"/>`,
          );
        }
      }
      dataSvg = lines.join("");
    }

    const baseLine = `<line x1="${plotX}" y1="${zeroY.toFixed(1)}" x2="${plotX + plotW}" y2="${zeroY.toFixed(1)}" stroke="${esc(c.inkMuted)}" stroke-width="1.2"/>`;
    plotSvg = gridLines.join("") + baseLine + dataSvg + catLabels;
  }

  let legendSvg = "";
  if (showLegend && legendItems.length > 0) {
    const stepW = Math.min(180, (svgW - 40) / legendItems.length);
    const totalW = stepW * legendItems.length;
    const startX = (svgW - totalW) / 2;
    const ly = svgH - 22;
    legendSvg = legendItems
      .map((item, idx) => {
        const visualIdx = slideDir === "rtl" ? legendItems.length - 1 - idx : idx;
        const x = startX + visualIdx * stepW + stepW / 2;
        return (
          `<rect x="${(x - 48).toFixed(1)}" y="${ly - 9}" width="12" height="12" rx="2" fill="${esc(item.color)}"/>` +
          `<text x="${(x - 30).toFixed(1)}" y="${ly + 1}" text-anchor="start" direction="${slideDir}" font-family="${esc(font)}, sans-serif" font-size="12" fill="${esc(c.ink)}">${esc(item.label)}</text>`
        );
      })
      .join("");
  }

  const ariaLabel = el.title ?? `${el.chartType} chart`;
  return (
    `<div class="negar-chart" dir="${slideDir}"${animAttr} style="width:100%;height:100%;background:${esc(c.surface)};border:1px solid ${esc(c.border)};border-radius:10px;display:flex;align-items:center;justify-content:center;overflow:hidden;">` +
    `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="100%" role="img" aria-label="${esc(ariaLabel)}" xmlns="http://www.w3.org/2000/svg">` +
    `${titleSvg}${plotSvg}${legendSvg}` +
    `</svg></div>`
  );
}
