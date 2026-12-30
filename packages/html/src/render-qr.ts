import type { QrElement, ResolvedDirection, ThemeTokens } from "@negar/core";

const QUIET_ZONE_MODULES = 4;

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Merge horizontal runs of dark QR modules into one crisp SVG path string. */
export function buildQrSvgPath(rows: readonly string[], size: number): string {
  const cmds: string[] = [];
  for (let y = 0; y < size; y += 1) {
    const row = rows[y] ?? "";
    let x = 0;
    while (x < size) {
      if (row[x] !== "1") {
        x += 1;
        continue;
      }
      const startX = x;
      while (x < size && row[x] === "1") x += 1;
      const runLen = x - startX;
      cmds.push(
        `M${startX + QUIET_ZONE_MODULES} ${y + QUIET_ZONE_MODULES}h${runLen}v1h-${runLen}z`,
      );
    }
  }
  return cmds.join("");
}

/**
 * Render a `QrElement` directly from `DeckIR` as an offline inline `<svg>` with a
 * 4-module white quiet zone (`#FFFFFF`) and crisp black modules (`#000000`). Zero network requests.
 */
export function renderQrHtml(
  el: QrElement,
  theme: ThemeTokens,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const animAttr = animatedIds.has(el.id)
    ? ` data-anim-id="${esc(el.id)}" data-anim-state="hidden"`
    : "";
  const total = el.size + QUIET_ZONE_MODULES * 2;
  const d = buildQrSvgPath(el.rows, el.size);
  const baseDir: ResolvedDirection = el.dir === "auto" ? slideDir : el.dir;
  const aria = el.label ?? el.payload;
  const captionHtml = el.label
    ? `<div class="negar-qr-label" dir="${baseDir}" style="margin-top:8px;font-size:15px;color:${esc(theme.colors.ink)};text-align:center;">${esc(el.label)}</div>`
    : "";

  return (
    `<div class="negar-qr" dir="${baseDir}"${animAttr} style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;">` +
    `<div style="background:#FFFFFF;border:1px solid ${esc(theme.colors.border)};border-radius:10px;padding:0;width:min(100%,calc(100% - ${el.label ? "36px" : "0px"}));aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;overflow:hidden;">` +
    `<svg viewBox="0 0 ${total} ${total}" width="100%" height="100%" shape-rendering="crispEdges" role="img" aria-label="${esc(aria)}" xmlns="http://www.w3.org/2000/svg">` +
    `<rect width="${total}" height="${total}" fill="#FFFFFF"/>` +
    `<path d="${d}" fill="#000000"/>` +
    `</svg></div>${captionHtml}</div>`
  );
}
