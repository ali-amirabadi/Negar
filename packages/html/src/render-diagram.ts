import type {
  DiagramElement,
  DiagramNode,
  DiagramSide,
  ResolvedDirection,
  ThemeTokens,
} from "@negar/core";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function anchorPoint(node: DiagramNode, side: DiagramSide): { x: number; y: number } {
  switch (side) {
    case "top":
      return { x: node.x + node.w / 2, y: node.y };
    case "bottom":
      return { x: node.x + node.w / 2, y: node.y + node.h };
    case "left":
      return { x: node.x, y: node.y + node.h / 2 };
    case "right":
      return { x: node.x + node.w, y: node.y + node.h / 2 };
  }
}

function edgePathD(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  sourceSide: DiagramSide,
): string {
  if (Math.abs(p1.x - p2.x) < 4 || Math.abs(p1.y - p2.y) < 4) {
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  const isHorizontalFirst = sourceSide === "left" || sourceSide === "right";
  if (isHorizontalFirst) {
    const midX = (p1.x + p2.x) / 2;
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} H ${midX.toFixed(1)} V ${p2.y.toFixed(1)} H ${p2.x.toFixed(1)}`;
  }
  const midY = (p1.y + p2.y) / 2;
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} V ${midY.toFixed(1)} H ${p2.x.toFixed(1)} V ${p2.y.toFixed(1)}`;
}

function diagramColors(theme: ThemeTokens) {
  const dark = theme.mode === "dark";
  return {
    primary: theme.colors.primary,
    secondary: theme.colors.secondary,
    accent: theme.colors.accent,
    ink: theme.colors.ink,
    muted: theme.colors.inkMuted,
    surface: theme.colors.surface,
    background: theme.colors.background,
    border: theme.colors.border,
    groupFill: dark ? "#1E1B4B" : "#F1EEFF",
    groupText: dark ? "#C4B5FD" : theme.colors.primary,
    diamondFill: dark ? "#451A03" : "#FEF3C7",
    ellipseFill: dark ? "#042F2E" : "#CCFBF1",
    noteFill: dark ? "#422006" : "#FEF3C7",
    actorBottomFill: dark ? "#312E81" : "#EDE9FE",
  };
}

function renderMultilineText(
  text: string,
  cx: number,
  cy: number,
  font: string,
  fontSize: number,
  fill: string,
  bold: boolean,
  dir: ResolvedDirection,
): string {
  const lines = text.split("\n");
  const lineH = fontSize * 1.25;
  const startY = cy - ((lines.length - 1) * lineH) / 2;
  const weight = bold ? "700" : "400";
  const tspans = lines
    .map(
      (ln, idx) =>
        `<tspan x="${cx.toFixed(1)}" y="${(startY + idx * lineH).toFixed(1)}">${esc(ln)}</tspan>`,
    )
    .join("");
  return `<text text-anchor="middle" dominant-baseline="central" direction="${dir}" font-family="${esc(font)}, sans-serif" font-size="${fontSize}" font-weight="${weight}" fill="${esc(fill)}">${tspans}</text>`;
}

function renderFlowchartSvg(
  el: DiagramElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
): string {
  const c = diagramColors(theme);
  const baseDir: ResolvedDirection = el.dir === "auto" ? slideDir : el.dir;
  const font = baseDir === "rtl" ? theme.typography.persianFont : theme.typography.latinFont;
  const markerEndId = `negar-arr-end-${el.id}`;
  const markerStartId = `negar-arr-start-${el.id}`;
  const defs =
    `<defs>` +
    `<marker id="${esc(markerEndId)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 0 0 L 10 5 L 0 10 z" fill="${esc(c.ink)}"/></marker>` +
    `<marker id="${esc(markerStartId)}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 10 0 L 0 5 L 10 10 z" fill="${esc(c.ink)}"/></marker>` +
    `</defs>`;

  const parts: string[] = [defs];

  for (const g of el.groups ?? []) {
    parts.push(
      `<rect x="${g.x.toFixed(1)}" y="${g.y.toFixed(1)}" width="${g.w.toFixed(1)}" height="${g.h.toFixed(1)}" rx="10" fill="${esc(c.groupFill)}" stroke="${esc(c.primary)}" stroke-width="1.6" stroke-dasharray="6 4"/>`,
      renderMultilineText(g.label, g.x + g.w / 2, g.y + 18, font, 12.5, c.groupText, true, baseDir),
    );
  }

  const nodeMap = new Map<string, DiagramNode>();
  for (const n of el.nodes ?? []) {
    nodeMap.set(n.id, n);
  }

  // Render nodes before edges so arrowheads remain crisp at node boundaries.
  for (const n of el.nodes ?? []) {
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    if (n.shape === "diamond") {
      const pts = `${cx.toFixed(1)},${n.y.toFixed(1)} ${(n.x + n.w).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(n.y + n.h).toFixed(1)} ${n.x.toFixed(1)},${cy.toFixed(1)}`;
      parts.push(
        `<polygon points="${pts}" fill="${esc(c.diamondFill)}" stroke="${esc(c.accent)}" stroke-width="2.2"/>`,
        renderMultilineText(n.label, cx, cy, font, 12.5, c.ink, true, baseDir),
      );
    } else if (n.shape === "ellipse") {
      parts.push(
        `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(n.w / 2).toFixed(1)}" ry="${(n.h / 2).toFixed(1)}" fill="${esc(c.ellipseFill)}" stroke="${esc(c.secondary)}" stroke-width="2.2"/>`,
        renderMultilineText(n.label, cx, cy, font, 13, c.ink, true, baseDir),
      );
    } else {
      const rx = n.shape === "roundRect" ? 10 : 3;
      parts.push(
        `<rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h.toFixed(1)}" rx="${rx}" fill="${esc(c.surface)}" stroke="${esc(c.primary)}" stroke-width="2.2"/>`,
        renderMultilineText(n.label, cx, cy, font, 13, c.ink, true, baseDir),
      );
    }
  }

  const labelParts: string[] = [];
  for (const e of el.edges ?? []) {
    const src = nodeMap.get(e.source);
    const dst = nodeMap.get(e.target);
    if (!src || !dst) continue;
    const p1 = anchorPoint(src, e.sourceSide);
    const p2 = anchorPoint(dst, e.targetSide);
    const d = edgePathD(p1, p2, e.sourceSide);
    const sw = e.stroke === "thick" ? 3 : 1.9;
    const dash = e.stroke === "dotted" ? ' stroke-dasharray="6 4"' : "";
    const mEnd = e.arrowEnd ? ` marker-end="url(#${esc(markerEndId)})"` : "";
    const mStart = e.arrowStart ? ` marker-start="url(#${esc(markerStartId)})"` : "";
    parts.push(
      `<path d="${d}" fill="none" stroke="${esc(c.ink)}" stroke-width="${sw}"${dash}${mStart}${mEnd}/>`,
    );
    if (e.label) {
      const lx = e.labelX ?? (p1.x + p2.x) / 2;
      const ly = e.labelY ?? (p1.y + p2.y) / 2;
      const lines = e.label.split("\n");
      const maxLen = lines.reduce((m, s) => Math.max(m, s.length), 1);
      const pw = Math.max(46, maxLen * 7.8 + 18);
      const ph = Math.max(22, lines.length * 16 + 8);
      labelParts.push(
        `<rect x="${(lx - pw / 2).toFixed(1)}" y="${(ly - ph / 2).toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="6" fill="${esc(c.background)}" stroke="${esc(c.border)}" stroke-width="1"/>`,
        renderMultilineText(e.label, lx, ly, font, 11.5, c.ink, true, baseDir),
      );
    }
  }

  parts.push(...labelParts);
  return parts.join("");
}

function renderSequenceSvg(
  el: DiagramElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
): string {
  const c = diagramColors(theme);
  const baseDir: ResolvedDirection = el.dir === "auto" ? slideDir : el.dir;
  const font = baseDir === "rtl" ? theme.typography.persianFont : theme.typography.latinFont;
  const markerSolidId = `negar-seq-solid-${el.id}`;
  const markerDottedId = `negar-seq-dot-${el.id}`;
  const defs =
    `<defs>` +
    `<marker id="${esc(markerSolidId)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 0 0 L 10 5 L 0 10 z" fill="${esc(c.ink)}"/></marker>` +
    `<marker id="${esc(markerDottedId)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 0 0 L 10 5 L 0 10 z" fill="${esc(c.secondary)}"/></marker>` +
    `</defs>`;

  const parts: string[] = [defs];

  for (const p of el.participants ?? []) {
    parts.push(
      `<line x1="${p.lifelineX.toFixed(1)}" y1="${p.lifelineY1.toFixed(1)}" x2="${p.lifelineX.toFixed(1)}" y2="${p.lifelineY2.toFixed(1)}" stroke="${esc(c.muted)}" stroke-width="1.4" stroke-dasharray="6 4"/>`,
    );
  }

  for (const p of el.participants ?? []) {
    const cx = p.x + p.w / 2;
    parts.push(
      `<rect x="${p.x.toFixed(1)}" y="${p.topY.toFixed(1)}" width="${p.w.toFixed(1)}" height="${p.h.toFixed(1)}" rx="6" fill="${esc(c.primary)}" stroke="${esc(c.ink)}" stroke-width="1.2"/>`,
      renderMultilineText(p.label, cx, p.topY + p.h / 2, font, 13, "#FFFFFF", true, baseDir),
    );
    if (p.bottomY !== undefined) {
      parts.push(
        `<rect x="${p.x.toFixed(1)}" y="${p.bottomY.toFixed(1)}" width="${p.w.toFixed(1)}" height="${p.h.toFixed(1)}" rx="6" fill="${esc(c.actorBottomFill)}" stroke="${esc(c.primary)}" stroke-width="1.2"/>`,
        renderMultilineText(p.label, cx, p.bottomY + p.h / 2, font, 12.5, c.ink, true, baseDir),
      );
    }
  }

  for (const n of el.notes ?? []) {
    parts.push(
      `<rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h.toFixed(1)}" rx="2" fill="${esc(c.noteFill)}" stroke="${esc(c.accent)}" stroke-width="1.4"/>`,
      renderMultilineText(
        n.lines.join("\n"),
        n.x + n.w / 2,
        n.y + n.h / 2,
        font,
        12,
        c.ink,
        false,
        baseDir,
      ),
    );
  }

  for (const m of el.messages ?? []) {
    const stroke = m.dotted ? c.secondary : c.ink;
    const markerId = m.dotted ? markerDottedId : markerSolidId;
    const dash = m.dotted ? ' stroke-dasharray="6 4"' : "";
    if (m.selfRight !== undefined && m.selfBottom !== undefined) {
      const d = `M ${m.startX.toFixed(1)} ${m.y.toFixed(1)} H ${m.selfRight.toFixed(1)} V ${m.selfBottom.toFixed(1)} H ${m.stopX.toFixed(1)}`;
      parts.push(
        `<path d="${d}" fill="none" stroke="${esc(stroke)}" stroke-width="2"${dash} marker-end="url(#${esc(markerId)})"/>`,
      );
      if (m.label) {
        const pw = Math.max(60, m.label.length * 7.8 + 18);
        const lx = m.selfRight + 6;
        const ly = (m.y + m.selfBottom) / 2;
        parts.push(
          `<rect x="${lx.toFixed(1)}" y="${(ly - 12).toFixed(1)}" width="${pw.toFixed(1)}" height="24" rx="5" fill="${esc(c.background)}"/>`,
          renderMultilineText(m.label, lx + pw / 2, ly, font, 12, c.ink, true, baseDir),
        );
      }
      continue;
    }

    const mStart = m.bidirectional ? ` marker-start="url(#${esc(markerId)})"` : "";
    parts.push(
      `<line x1="${m.startX.toFixed(1)}" y1="${m.y.toFixed(1)}" x2="${m.stopX.toFixed(1)}" y2="${m.y.toFixed(1)}" stroke="${esc(stroke)}" stroke-width="2"${dash}${mStart} marker-end="url(#${esc(markerId)})"/>`,
    );
    if (m.label) {
      const midX = (m.startX + m.stopX) / 2;
      const pw = Math.max(70, m.label.length * 7.8 + 18);
      parts.push(
        `<rect x="${(midX - pw / 2).toFixed(1)}" y="${(m.y - 26).toFixed(1)}" width="${pw.toFixed(1)}" height="22" rx="5" fill="${esc(c.background)}"/>`,
        renderMultilineText(m.label, midX, m.y - 15, font, 12, c.ink, true, baseDir),
      );
    }
  }

  return parts.join("");
}

/**
 * Render a `DiagramElement` into an offline, self-contained inline `<svg>` built from the
 * exact same Deck IR coordinates used by OOXML PPTX export. Zero network requests, zero scripts.
 */
export function renderDiagramHtml(
  el: DiagramElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const animAttr = animatedIds.has(el.id)
    ? ` data-anim-id="${esc(el.id)}" data-anim-state="hidden"`
    : "";
  const pad = 12;
  const vbX = (el.offsetX - pad).toFixed(1);
  const vbY = (el.offsetY - pad).toFixed(1);
  const vbW = (el.width + pad * 2).toFixed(1);
  const vbH = (el.height + pad * 2).toFixed(1);
  const body =
    el.diagramType === "flowchart"
      ? renderFlowchartSvg(el, theme, slideDir)
      : renderSequenceSvg(el, theme, slideDir);

  return (
    `<div class="negar-diagram" dir="${slideDir}"${animAttr} style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;">` +
    `<svg viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(el.diagramType)} diagram" xmlns="http://www.w3.org/2000/svg">` +
    `${body}</svg></div>`
  );
}
