import { segmentBidiRuns, stripIsolates } from "@negar/bidi";
import type { LayoutRect, QrElement, ResolvedDirection, ThemeTokens } from "@negar/core";
import { escapeXml, inToEmu, parseHexColor, ptToEmu, ptToHundredths } from "./xml.ts";

export interface RenderQrCtx {
  readonly theme: ThemeTokens;
  readonly slideDir: ResolvedDirection;
  allocShapeId(): number;
  registerAnimationTarget?(elementId: string, spid: number): void;
}

const QUIET_ZONE_MODULES = 4;

/**
 * Build merged horizontal dark-module rectangles inside an OOXML `<a:custGeom>` path list
 * so the entire QR code is one razor-sharp editable vector shape with minimal XML overhead.
 */
export function buildQrCustGeomPathsXml(rows: readonly string[], size: number): string {
  const total = size + QUIET_ZONE_MODULES * 2;
  const parts: string[] = [];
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
      const x1 = startX + QUIET_ZONE_MODULES;
      const x2 = x + QUIET_ZONE_MODULES;
      const y1 = y + QUIET_ZONE_MODULES;
      const y2 = y1 + 1;
      parts.push(
        `<a:path w="${total}" h="${total}">` +
          `<a:moveTo><a:pt x="${x1}" y="${y1}"/></a:moveTo>` +
          `<a:lnTo><a:pt x="${x2}" y="${y1}"/></a:lnTo>` +
          `<a:lnTo><a:pt x="${x2}" y="${y2}"/></a:lnTo>` +
          `<a:lnTo><a:pt x="${x1}" y="${y2}"/></a:lnTo>` +
          `<a:close/></a:path>`,
      );
    }
  }
  return parts.join("");
}

function buildCaptionXml(
  text: string,
  theme: ThemeTokens,
  dir: ResolvedDirection,
  shapeId: number,
  xIn: number,
  yIn: number,
  wIn: number,
  hIn: number,
): string {
  const baseLang = dir === "rtl" ? "fa-IR" : "en-US";
  const rtlAttr = dir === "rtl" ? ' rtl="1"' : ' rtl="0"';
  const colorHex = parseHexColor(theme.colors.ink).rgb;
  const sz = ptToHundredths(12.5);
  const runs = segmentBidiRuns(stripIsolates(text), baseLang)
    .filter((r) => r.text.length > 0)
    .map((r) => {
      const latinFont =
        r.lang === "fa-IR" ? theme.typography.persianFont : theme.typography.latinFont;
      return (
        `<a:r><a:rPr lang="${r.lang}" sz="${sz}" dirty="0">` +
        `<a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>` +
        `<a:latin typeface="${escapeXml(latinFont)}"/>` +
        `<a:ea typeface="${escapeXml(latinFont)}"/>` +
        `<a:cs typeface="${escapeXml(theme.typography.persianFont)}"/>` +
        `</a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`
      );
    })
    .join("");
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId}" name="QrCaption_${shapeId}"/>` +
    `<p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(xIn)}" y="${inToEmu(yIn)}"/>` +
    `<a:ext cx="${Math.max(12700, inToEmu(wIn))}" cy="${Math.max(12700, inToEmu(hIn))}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" tIns="0" bIns="0" anchor="t">` +
    `<a:noAutofit/></a:bodyPr><a:lstStyle/>` +
    `<a:p><a:pPr algn="ctr"${rtlAttr}/>${runs}<a:endParaRPr lang="${baseLang}" sz="${sz}"/></a:p>` +
    `</p:txBody></p:sp>`
  );
}

/**
 * Render a `QrElement` directly from `DeckIR` as a crisp white quiet-zone card plus a single
 * merged vector `<a:custGeom>` dark-module shape (always high-contrast black-on-white for
 * reliable optical scanning even on dark themes). Browser-safe: zero `node:` imports.
 */
export function renderQrShapes(el: QrElement, rect: LayoutRect, ctx: RenderQrCtx): string {
  const captionH = el.label ? 0.45 : 0;
  const maxQrH = Math.max(0.8, rect.h - captionH - 0.08);
  const sideIn = Math.max(0.8, Math.min(rect.w, maxQrH));
  const cardX = rect.x + (rect.w - sideIn) / 2;
  const cardY = rect.y + Math.max(0, (rect.h - captionH - sideIn) / 2);

  const cardId = ctx.allocShapeId();
  const vectorId = ctx.allocShapeId();
  ctx.registerAnimationTarget?.(el.id, vectorId);

  const borderHex = parseHexColor(ctx.theme.colors.border).rgb;
  const cardXml =
    `<p:sp><p:nvSpPr><p:cNvPr id="${cardId}" name="QrQuietZone_${el.id}"/>` +
    `<p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(cardX)}" y="${inToEmu(cardY)}"/>` +
    `<a:ext cx="${inToEmu(sideIn)}" cy="${inToEmu(sideIn)}"/></a:xfrm>` +
    `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 4000"/></a:avLst></a:prstGeom>` +
    `<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>` +
    `<a:ln w="${ptToEmu(1)}"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:ln></p:spPr>` +
    `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;

  const pathsXml = buildQrCustGeomPathsXml(el.rows, el.size);
  const vectorXml =
    `<p:sp><p:nvSpPr><p:cNvPr id="${vectorId}" name="QrModules_${el.id}"/>` +
    `<p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${inToEmu(cardX)}" y="${inToEmu(cardY)}"/>` +
    `<a:ext cx="${inToEmu(sideIn)}" cy="${inToEmu(sideIn)}"/></a:xfrm>` +
    `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/>` +
    `<a:rect l="l" t="t" r="r" b="b"/><a:pathLst>${pathsXml}</a:pathLst></a:custGeom>` +
    `<a:solidFill><a:srgbClr val="000000"/></a:solidFill>` +
    `<a:ln w="3175" cap="flat"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></p:spPr>` +
    `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;

  const baseDir: ResolvedDirection = el.dir === "auto" ? ctx.slideDir : el.dir;
  const captionXml = el.label
    ? buildCaptionXml(
        el.label,
        ctx.theme,
        baseDir,
        ctx.allocShapeId(),
        rect.x,
        cardY + sideIn + 0.08,
        rect.w,
        captionH,
      )
    : "";

  return cardXml + vectorXml + captionXml;
}
