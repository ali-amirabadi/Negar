import {
  convertDigitsForRuns,
  expandTemplateVars,
  segmentBidiRuns,
  wrapHtmlIsolates,
} from "@negar/bidi";
import {
  CHROME_PROGRESS_HEIGHT_IN,
  type CodeElement,
  type DeckIR,
  type HeadingElement,
  type ImageElement,
  type LayoutBox,
  type ListElement,
  type ListItem,
  type MathElement,
  type Paragraph,
  type ResolvedAsset,
  type ResolvedDirection,
  type ShapeElement,
  type SlideElement,
  type SlideIR,
  sanitizeHref,
  type TableElement,
  type TextElement,
  type ThemeTokens,
} from "@negar/core";
import temml from "temml";
import { renderAlgorithmHtml } from "./render-algorithm.ts";
import { renderChartHtml } from "./render-chart.ts";
import { renderDiagramHtml } from "./render-diagram.ts";
import { renderMemoryHtml } from "./render-memory.ts";
import { renderQrHtml } from "./render-qr.ts";
import { buildHtmlAnimationSchedule, type ScheduledClickGroup } from "./schedule.ts";

export interface RenderHtmlOptions {
  /** Override code font CSS family (default: theme.typography.codeFont + monospace fallback). */
  readonly codeFont?: string;
  /** Tab stop width for expanding `\t` inside code blocks (default: 4). */
  readonly tabSize?: number;
  /** Initial 0-based slide index when opening the presentation (default: 0). */
  readonly initialSlide?: number;
}

const PX_PER_INCH = 96;
const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const triplet = (a << 16) | (b << 8) | c;
    out +=
      (BASE64_CHARS[(triplet >> 18) & 63] ?? "") +
      (BASE64_CHARS[(triplet >> 12) & 63] ?? "") +
      (BASE64_CHARS[(triplet >> 6) & 63] ?? "") +
      (BASE64_CHARS[triplet & 63] ?? "");
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const a = bytes[i] ?? 0;
    out += `${BASE64_CHARS[(a >> 2) & 63] ?? ""}${BASE64_CHARS[(a << 4) & 63] ?? ""}==`;
  } else if (rem === 2) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    out +=
      (BASE64_CHARS[(a >> 2) & 63] ?? "") +
      (BASE64_CHARS[((a & 3) << 4) | (b >> 4)] ?? "") +
      (BASE64_CHARS[(b & 15) << 2] ?? "") +
      "=";
  }
  return out;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function expandTabs(text: string, tabSize: number): string {
  let col = 0;
  let out = "";
  for (const ch of text) {
    if (ch === "\t") {
      const spaces = tabSize - (col % tabSize);
      out += " ".repeat(spaces);
      col += spaces;
    } else if (ch === "\n") {
      out += ch;
      col = 0;
    } else {
      out += ch;
      col += 1;
    }
  }
  return out;
}

function resolveDir(dir: Paragraph["dir"], fallback: ResolvedDirection): ResolvedDirection {
  return dir === "auto" ? fallback : dir;
}

function renderMathToMathml(latex: string, displayMode: boolean): string {
  try {
    return temml.renderToString(latex, {
      displayMode,
      annotate: false,
      throwOnError: true,
      strict: false,
      trust: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `<span class="negar-math-error" data-math-error="${escapeHtml(msg)}">${escapeHtml(latex)}</span>`;
  }
}

function hexWithOpacityToCss(hex: string, opacity?: number): string {
  if (opacity === undefined || opacity >= 1) return hex;
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length < 6) return hex;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, opacity)).toFixed(3);
  return `rgba(${r},${g},${b},${a})`;
}

const SLIDE_HREF_RE = /^#slide-(\d+)$/;

function renderParagraphInner(paragraph: Paragraph, fallbackDir: ResolvedDirection): string {
  const dir = resolveDir(paragraph.dir, fallbackDir);
  const baseLang = dir === "rtl" ? "fa-IR" : "en-US";
  const parts: string[] = [];

  for (const span of paragraph.spans) {
    if (span.style?.math) {
      const mml = renderMathToMathml(span.text, false);
      parts.push(`<span class="negar-math-inline" dir="ltr">${mml}</span>`);
      continue;
    }
    const isCode = span.style?.code === true;
    const content = isCode
      ? escapeHtml(span.text)
      : escapeHtml(
          wrapHtmlIsolates(
            span.runs && span.runs.length > 0 ? span.runs : segmentBidiRuns(span.text, baseLang),
            baseLang,
          ),
        );

    let html = isCode ? `<code class="negar-inline-code">${content}</code>` : content;
    if (span.style?.color) {
      html = `<span style="color:${escapeHtml(span.style.color)}">${html}</span>`;
    }
    if (span.style?.bold) html = `<strong>${html}</strong>`;
    if (span.style?.italic) html = `<em>${html}</em>`;
    if (span.style?.strikethrough) html = `<del>${html}</del>`;
    if (span.style?.underline) html = `<u>${html}</u>`;
    if (span.style?.href) {
      const safe = sanitizeHref(span.style.href);
      if (safe) {
        const slideMatch = SLIDE_HREF_RE.exec(safe.trim());
        if (slideMatch) {
          const targetIdx = Math.max(0, Number(slideMatch[1]) - 1);
          html = `<a class="negar-slide-link" href="${escapeHtml(safe)}" data-goto-slide="${targetIdx}">${html}</a>`;
        } else {
          html = `<a href="${escapeHtml(safe)}" rel="noopener noreferrer">${html}</a>`;
        }
      }
    }
    parts.push(html);
  }
  return parts.join("");
}

function alignToCss(align: Paragraph["align"]): string | undefined {
  if (align === "center") return "center";
  if (align === "start") return "start";
  if (align === "end") return "end";
  if (align === "justify") return "justify";
  return undefined;
}

function anchorToJustify(anchor: "t" | "ctr" | "b" | undefined): string {
  if (anchor === "ctr") return "center";
  if (anchor === "b") return "flex-end";
  return "flex-start";
}

function renderHeading(
  el: HeadingElement,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const dir = resolveDir(el.paragraph.dir, slideDir);
  const tag = `h${el.level}`;
  const styles: string[] = ["width:100%"];
  if (el.fontSizePt !== undefined) {
    styles.push(`font-size:${((el.fontSizePt * PX_PER_INCH) / 72).toFixed(2)}px`);
  }
  if (el.color) styles.push(`color:${escapeHtml(el.color)}`);
  const ta = alignToCss(el.paragraph.align);
  if (ta) styles.push(`text-align:${ta}`);
  const inner = `<${tag} class="negar-heading negar-h${el.level}" dir="${dir}" style="${styles.join(";")}"${animAttrs(el.id, animatedIds)}>${renderParagraphInner(el.paragraph, slideDir)}</${tag}>`;
  if (el.anchor && el.anchor !== "t") {
    return `<div class="negar-anchor-wrap" style="justify-content:${anchorToJustify(el.anchor)}">${inner}</div>`;
  }
  return inner;
}

function renderText(
  el: TextElement,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const pStylesBase: string[] = [];
  if (el.fontSizePt !== undefined) {
    pStylesBase.push(`font-size:${((el.fontSizePt * PX_PER_INCH) / 72).toFixed(2)}px`);
  }
  if (el.color) pStylesBase.push(`color:${escapeHtml(el.color)}`);
  if (el.bold) pStylesBase.push("font-weight:700");
  if (el.italic) pStylesBase.push("font-style:italic");
  const paras = el.paragraphs
    .map((p) => {
      const dir = resolveDir(p.dir, slideDir);
      const ta = alignToCss(p.align);
      const styles = ta ? [...pStylesBase, `text-align:${ta}`] : pStylesBase;
      const styleAttr = styles.length > 0 ? ` style="${styles.join(";")}"` : "";
      return `<p class="negar-para" dir="${dir}"${styleAttr}>${renderParagraphInner(p, slideDir)}</p>`;
    })
    .join("");
  const wrapStyle =
    el.anchor && el.anchor !== "t"
      ? ` style="height:100%;display:flex;flex-direction:column;justify-content:${anchorToJustify(el.anchor)}"`
      : "";
  return `<div class="negar-text"${wrapStyle}${animAttrs(el.id, animatedIds)}>${paras}</div>`;
}

function renderListItems(
  items: readonly ListItem[],
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  return items
    .map((item) => {
      const dir = resolveDir(item.paragraph.dir, slideDir);
      const nested = (item.children ?? [])
        .map((child) => {
          const tag = child.ordered ? "ol" : "ul";
          const childDir = resolveDir(child.dir, slideDir);
          const startAttr =
            child.ordered && child.start !== undefined ? ` start="${child.start}"` : "";
          return `<${tag} class="negar-list" dir="${childDir}"${startAttr}>${renderListItems(child.items, childDir, animatedIds)}</${tag}>`;
        })
        .join("");
      return `<li class="negar-li" dir="${dir}"${animAttrs(item.id, animatedIds)}>${renderParagraphInner(item.paragraph, slideDir)}${nested}</li>`;
    })
    .join("");
}

function renderList(
  el: ListElement,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const tag = el.ordered ? "ol" : "ul";
  const listDir = resolveDir(el.dir, slideDir);
  const startAttr = el.ordered && el.start !== undefined ? ` start="${el.start}"` : "";
  return `<${tag} class="negar-list negar-list-root" dir="${listDir}"${startAttr}${animAttrs(el.id, animatedIds)}>${renderListItems(el.items, listDir, animatedIds)}</${tag}>`;
}

function renderCodeLineTokens(
  line: CodeElement["lines"][number],
  endIdx: number,
  tabSize: number,
  defaultColor: string,
  commentColor: string,
): string {
  const parts: string[] = [];
  let cursor = 0;
  let col = 0;
  for (const tok of line.tokens) {
    if (cursor >= endIdx) break;
    const take = Math.min(tok.text.length, endIdx - cursor);
    const slice = tok.text.slice(0, take);
    let expanded = "";
    for (const ch of slice) {
      if (ch === "\t") {
        const sp = tabSize - (col % tabSize);
        expanded += " ".repeat(sp);
        col += sp;
      } else {
        expanded += ch;
        col += 1;
      }
    }
    const color = tok.color ?? (tok.commentKind ? commentColor : defaultColor);
    const styles = [`color:${escapeHtml(color)}`];
    if (tok.bold) styles.push("font-weight:700");
    if (tok.italic) styles.push("font-style:italic");
    parts.push(`<span style="${styles.join(";")}">${escapeHtml(expanded)}</span>`);
    cursor += tok.text.length;
  }
  if (cursor < endIdx) {
    const rest = expandTabs(line.raw.slice(cursor, endIdx), tabSize);
    parts.push(`<span style="color:${escapeHtml(defaultColor)}">${escapeHtml(rest)}</span>`);
  }
  return parts.join("");
}

function renderCode(
  el: CodeElement,
  theme: ThemeTokens,
  tabSize: number,
  animatedIds: ReadonlySet<string>,
): string {
  const highlightSet = new Set(el.highlightLines ?? []);
  const sizePx = ((el.fontSizePt ?? theme.typography.codeSizePt) * PX_PER_INCH) / 72;
  const rows = el.lines
    .map((line) => {
      const hlClass = highlightSet.has(line.lineNumber) ? " negar-code-line-hl" : "";
      if (line.comment?.hasPersian && line.comment.startCharIndex > 0) {
        const codePart = renderCodeLineTokens(
          line,
          line.comment.startCharIndex,
          tabSize,
          theme.codePalette.foreground,
          theme.codePalette.comment,
        );
        const commentRuns =
          line.comment.runs && line.comment.runs.length > 0
            ? line.comment.runs
            : segmentBidiRuns(line.comment.text, "fa-IR");
        const commentText = escapeHtml(wrapHtmlIsolates(commentRuns, "fa-IR"));
        return (
          `<div class="negar-code-line${hlClass}" data-line-id="${escapeHtml(`${el.id}:line:${line.lineNumber}`)}">` +
          `<span class="negar-code-part">${codePart}</span>` +
          `<span class="negar-comment" dir="rtl" style="color:${escapeHtml(theme.codePalette.comment)}">${commentText}</span>` +
          `</div>`
        );
      }
      const tokens = renderCodeLineTokens(
        line,
        line.raw.length,
        tabSize,
        theme.codePalette.foreground,
        theme.codePalette.comment,
      );
      return `<div class="negar-code-line${hlClass}">${tokens || " "}</div>`;
    })
    .join("");

  const stepBands =
    el.steps && el.steps.length > 0
      ? el.steps
          .map((stepLines, sIdx) => {
            const inner = stepLines
              .map((ln) => {
                const topPx = (
                  (theme.spacing.boxPaddingIn +
                    (ln - 1) *
                      (((el.fontSizePt ?? theme.typography.codeSizePt) / 72) *
                        theme.typography.codeLineHeight)) *
                  PX_PER_INCH
                ).toFixed(2);
                const hPx = (
                  ((el.fontSizePt ?? theme.typography.codeSizePt) / 72) *
                  theme.typography.codeLineHeight *
                  PX_PER_INCH
                ).toFixed(2);
                return `<div class="negar-code-step-band" style="top:${topPx}px;height:${hPx}px"></div>`;
              })
              .join("");
            return `<div class="negar-code-step-group"${animAttrs(`${el.id}:step:${sIdx}`, animatedIds)}>${inner}</div>`;
          })
          .join("")
      : "";

  const calloutsHtml =
    el.callouts && el.callouts.length > 0
      ? `<div class="negar-code-callouts">${el.callouts
          .map((c) => {
            const runs = segmentBidiRuns(c.text, "fa-IR");
            const body = escapeHtml(wrapHtmlIsolates(runs, "fa-IR"));
            return (
              `<div class="negar-code-callout" dir="rtl"${animAttrs(c.id, animatedIds)}>` +
              `<span class="negar-code-callout-line">خط ${c.line}</span>` +
              `<span>${body}</span></div>`
            );
          })
          .join("")}</div>`
      : "";

  const cardHtml =
    `<div class="negar-code-card" dir="ltr" style="font-size:${sizePx.toFixed(2)}px"${el.callouts && el.callouts.length > 0 ? "" : animAttrs(el.id, animatedIds)}>` +
    `${stepBands}<pre class="negar-code-pre" dir="ltr"><code>${rows}</code></pre></div>`;

  if (el.callouts && el.callouts.length > 0) {
    return `<div class="negar-code-wrap"${animAttrs(el.id, animatedIds)}>${cardHtml}${calloutsHtml}</div>`;
  }
  return cardHtml;
}

function mapTableAlign(align: "start" | "center" | "end" | "justify" | undefined): string {
  return align === "center" || align === "end" ? align : "start";
}

const SAFE_IMAGE_MIME_RE = /^image\/[a-z0-9.+-]+$/i;

function renderTable(
  el: TableElement,
  slideDir: ResolvedDirection,
  animatedIds: ReadonlySet<string>,
): string {
  const dir = resolveDir(el.dir, slideDir);
  const thead =
    el.headers.length > 0
      ? `<thead><tr>${el.headers
          .map((cell) => {
            const align = mapTableAlign(cell.align);
            const inner = cell.paragraphs.map((p) => renderParagraphInner(p, dir)).join("<br>");
            return `<th style="text-align:${align}">${inner}</th>`;
          })
          .join("")}</tr></thead>`
      : "";
  const tbody = `<tbody>${el.rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => {
            const align = mapTableAlign(cell.align);
            const inner = cell.paragraphs.map((p) => renderParagraphInner(p, dir)).join("<br>");
            return `<td style="text-align:${align}">${inner}</td>`;
          })
          .join("")}</tr>`,
    )
    .join("")}</tbody>`;
  return `<div class="negar-table-wrap"${animAttrs(el.id, animatedIds)}><table class="negar-table" dir="${dir}">${thead}${tbody}</table></div>`;
}

function renderImage(
  el: ImageElement,
  assetsById: ReadonlyMap<string, ResolvedAsset>,
  assetsByPath: ReadonlyMap<string, ResolvedAsset>,
  animatedIds: ReadonlySet<string>,
): string {
  const asset =
    (el.resolvedAssetId ? assetsById.get(el.resolvedAssetId) : undefined) ??
    assetsByPath.get(el.src);
  if (!asset?.bytes || !SAFE_IMAGE_MIME_RE.test(asset.mimeType)) {
    return `<div class="negar-image-placeholder"${animAttrs(el.id, animatedIds)}>[Image: ${escapeHtml(el.alt || el.src)}]</div>`;
  }
  const b64 = bytesToBase64(asset.bytes);
  const mime = escapeHtml(asset.mimeType);
  const alt = escapeHtml(el.alt);
  const fit = el.fit === "cover" ? "cover" : "contain";
  return `<img class="negar-image" src="data:${mime};base64,${b64}" alt="${alt}" style="object-fit:${fit}"${animAttrs(el.id, animatedIds)}>`;
}

function animAttrs(id: string, animatedIds: ReadonlySet<string>): string {
  return animatedIds.has(id) ? ` data-anim-id="${escapeHtml(id)}" data-anim-state="hidden"` : "";
}

function renderShape(
  el: ShapeElement,
  theme: ThemeTokens,
  animatedIds: ReadonlySet<string>,
): string {
  if (el.shape === "divider" || el.shape === "line") {
    const color = escapeHtml(hexWithOpacityToCss(el.fill ?? theme.colors.border, el.fillOpacity));
    return `<hr class="negar-divider" style="background:${color}"${animAttrs(el.id, animatedIds)}>`;
  }
  const fill = escapeHtml(hexWithOpacityToCss(el.fill ?? theme.colors.surface, el.fillOpacity));
  const radius =
    el.shape === "ellipse"
      ? "50%"
      : el.shape === "rounded-rect"
        ? `${(theme.spacing.cornerRadiusIn * PX_PER_INCH).toFixed(1)}px`
        : "0";
  const border = el.stroke
    ? `border:${el.strokeWidthPt ?? 1}px solid ${escapeHtml(el.stroke)};`
    : "";
  return `<div class="negar-shape" style="background:${fill};border-radius:${radius};${border}"${animAttrs(el.id, animatedIds)}></div>`;
}

function renderMathBlock(el: MathElement, animatedIds: ReadonlySet<string>): string {
  const mml = renderMathToMathml(el.latex, true);
  return `<div class="negar-math-display" dir="ltr"${animAttrs(el.id, animatedIds)}>${mml}</div>`;
}

function renderBox(
  box: LayoutBox,
  slideDir: ResolvedDirection,
  theme: ThemeTokens,
  assetsById: ReadonlyMap<string, ResolvedAsset>,
  assetsByPath: ReadonlyMap<string, ResolvedAsset>,
  tabSize: number,
  animatedIds: ReadonlySet<string>,
): string {
  const x = (box.rect.x * PX_PER_INCH).toFixed(2);
  const y = (box.rect.y * PX_PER_INCH).toFixed(2);
  const w = (box.rect.w * PX_PER_INCH).toFixed(2);
  const h = (box.rect.h * PX_PER_INCH).toFixed(2);
  const el: SlideElement = box.element;

  let inner = "";
  switch (el.kind) {
    case "heading":
      inner = renderHeading(el, slideDir, animatedIds);
      break;
    case "text":
      inner = renderText(el, slideDir, animatedIds);
      break;
    case "list":
      inner = renderList(el, slideDir, animatedIds);
      break;
    case "code":
      inner = renderCode(el, theme, tabSize, animatedIds);
      break;
    case "math":
      inner = renderMathBlock(el, animatedIds);
      break;
    case "table":
      inner = renderTable(el, slideDir, animatedIds);
      break;
    case "chart":
      inner = renderChartHtml(el, theme, slideDir, animatedIds);
      break;
    case "memory":
      inner = renderMemoryHtml(el, theme, slideDir, animatedIds);
      break;
    case "algorithm":
      inner = renderAlgorithmHtml(el, theme, slideDir, animatedIds);
      break;
    case "qr":
      inner = renderQrHtml(el, theme, slideDir, animatedIds);
      break;
    case "diagram":
      inner = renderDiagramHtml(el, theme, slideDir, animatedIds);
      break;
    case "image":
      inner = renderImage(el, assetsById, assetsByPath, animatedIds);
      break;
    case "shape":
      inner = renderShape(el, theme, animatedIds);
      break;
  }

  const morphAttr =
    "morphId" in el && typeof el.morphId === "string" && el.morphId.length > 0
      ? ` data-morph-id="${escapeHtml(el.morphId)}"`
      : "";
  return `<div class="negar-box"${morphAttr} style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${box.zIndex}">${inner}</div>`;
}

function buildCss(theme: ThemeTokens, codeFontCss: string, stageW: number, stageH: number): string {
  const c = theme.colors;
  const t = theme.typography;
  const padPx = (theme.spacing.boxPaddingIn * PX_PER_INCH).toFixed(1);
  const radiusPx = (theme.spacing.cornerRadiusIn * PX_PER_INCH).toFixed(1);
  const ptToPx = (pt: number): string => ((pt * PX_PER_INCH) / 72).toFixed(2);

  const isDarkTheme = theme.mode === "dark";
  const inlineCodeColor = isDarkTheme ? "#C4B5FD" : c.primary;
  const inlineCodeBg = isDarkTheme ? "rgba(196,181,253,0.14)" : c.surfaceAlt;

  return `
:root{
  --bg:${c.background};
  --surface:${c.surface};
  --surface-alt:${c.surfaceAlt};
  --ink:${c.ink};
  --ink-muted:${c.inkMuted};
  --primary:${c.primary};
  --inline-code-color:${inlineCodeColor};
  --inline-code-bg:${inlineCodeBg};
  --secondary:${c.secondary};
  --accent:${c.accent};
  --border:${c.border};
  --code-bg:${c.codeBackground};
  --code-border:${c.codeBorder};
  --code-ink:${c.codeInk};
  --tbl-hdr-bg:${c.tableHeaderBg};
  --tbl-hdr-ink:${c.tableHeaderInk};
  --tbl-stripe:${c.tableStripeBg};
  --font-fa:"${escapeHtml(t.persianFont)}","Vazirmatn","Segoe UI","Tahoma",sans-serif;
  --font-en:"${escapeHtml(t.latinFont)}","Sora","Segoe UI",sans-serif;
  --font-code:${codeFontCss};
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#09090f;color:var(--ink);font-family:var(--font-fa),var(--font-en)}
.negar-viewport{position:relative;width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;overflow:hidden}
.negar-stage{flex:0 0 auto;position:relative;width:${stageW}px;height:${stageH}px;transform-origin:center center;background:var(--bg);overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.negar-slide{position:absolute;inset:0;background:var(--bg);opacity:0;visibility:hidden;pointer-events:none}
.negar-slide.is-active{opacity:1;visibility:visible;pointer-events:auto;z-index:2}
.negar-slide[data-transition="fade"].is-entering{animation:trFade var(--tr-dur,400ms) ease both}
.negar-slide[data-transition="push"].is-entering{animation:trPushLeft var(--tr-dur,400ms) ease both}
.negar-slide[data-transition="push"][data-tr-dir="right"].is-entering{animation:trPushRight var(--tr-dur,400ms) ease both}
.negar-slide[data-transition="wipe"].is-entering{animation:trWipe var(--tr-dur,400ms) ease both}
.negar-slide[data-transition="split"].is-entering{animation:trSplit var(--tr-dur,400ms) ease both}
.negar-slide[data-transition="morph"].is-entering{animation:trFade var(--tr-dur,800ms) ease both}
.negar-accent-bar{position:absolute;left:0;top:0;right:0;height:9px;z-index:100}
.negar-header{position:absolute;top:${Math.round(0.14 * PX_PER_INCH)}px;height:${Math.round(0.34 * PX_PER_INCH)}px;display:flex;align-items:center;font-size:${ptToPx(10)}px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:90}
.negar-logo{position:absolute;top:${Math.round(0.13 * PX_PER_INCH)}px;max-width:${Math.round(1.1 * PX_PER_INCH)}px;max-height:${Math.round(0.36 * PX_PER_INCH)}px;object-fit:contain;z-index:90}
.negar-footer{position:absolute;bottom:${Math.round(0.2 * PX_PER_INCH)}px;height:${Math.round(0.34 * PX_PER_INCH)}px;display:flex;align-items:center;border-top:1px solid var(--border);font-size:${ptToPx(10)}px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:90}
.negar-progress-track{position:absolute;left:0;right:0;bottom:0;height:${Math.round(CHROME_PROGRESS_HEIGHT_IN * PX_PER_INCH)}px;background:var(--border);z-index:95}
.negar-progress-fill{position:absolute;top:0;bottom:0;background:var(--primary)}
.negar-box{position:absolute;overflow:visible}
.negar-heading{font-weight:800;line-height:1.25;color:var(--ink)}
.negar-h1{font-size:${ptToPx(t.titleSizePt)}px}
.negar-h2{font-size:${ptToPx(t.headingSizePt)}px}
.negar-h3{font-size:${ptToPx(t.subtitleSizePt)}px}
.negar-h4,.negar-h5,.negar-h6{font-size:${ptToPx(t.bodySizePt)}px}
.negar-para{font-size:${ptToPx(t.bodySizePt)}px;line-height:${t.lineHeight};color:var(--ink)}
.negar-inline-code{font-family:var(--font-code);font-size:.9em;color:var(--inline-code-color);padding:0 4px;border-radius:4px;background:var(--inline-code-bg);direction:ltr;unicode-bidi:isolate}
.negar-slide[data-layout="full-bleed"] .negar-inline-code{color:#C4B5FD;background:rgba(196,181,253,0.16)}
.negar-math-inline{display:inline-block;direction:ltr;unicode-bidi:isolate;vertical-align:middle;padding:0 2px}
.negar-math-display{width:100%;height:100%;display:flex;align-items:center;justify-content:center;direction:ltr;font-size:${ptToPx(t.bodySizePt + 2)}px;color:var(--ink)}
.negar-math-error{color:#DC2626;font-family:var(--font-code);font-size:.9em}
.negar-list{list-style-position:outside;padding-inline-start:1.5em;font-size:${ptToPx(t.bodySizePt)}px;line-height:${t.lineHeight}}
.negar-li{margin-bottom:0.35em;color:var(--ink)}
.negar-li::marker{color:var(--primary)}
.negar-code-wrap{width:100%;height:100%;display:flex;flex-direction:column;gap:8px}
.negar-code-card{position:relative;width:100%;height:100%;background:var(--code-bg);border:1.5px solid var(--code-border);border-radius:${radiusPx}px;padding:${padPx}px;overflow:hidden;font-family:var(--font-code);line-height:${t.codeLineHeight};color:var(--code-ink)}
.negar-code-wrap .negar-code-card{height:auto;flex:0 0 auto}
.negar-code-pre{position:relative;z-index:2;margin:0;white-space:pre;font-family:var(--font-code)}
.negar-code-step-group{position:absolute;inset:0;pointer-events:none;z-index:1}
.negar-code-step-band{position:absolute;left:4px;right:4px;background:rgba(109,74,255,.28);border-left:4px solid #A78BFA;border-radius:3px}
.negar-code-callouts{display:flex;flex-direction:column;gap:6px}
.negar-code-callout{display:flex;align-items:center;gap:10px;padding:6px 12px;border-radius:8px;background:var(--surface);border:1px solid var(--primary);color:var(--ink);font-family:var(--font-fa);font-size:${ptToPx(13)}px;line-height:1.35}
.negar-code-callout-line{flex:0 0 auto;background:var(--primary);color:#fff;border-radius:5px;padding:1px 8px;font-size:${ptToPx(11)}px;font-weight:700}
.negar-code-line{display:flex;align-items:baseline;white-space:pre;padding:0 6px;border-radius:4px}
.negar-code-line-hl{background:rgba(109,74,255,.22)}
.negar-comment{font-family:var(--font-fa);font-style:italic;unicode-bidi:isolate;margin-inline-start:0.25em}
.negar-table-wrap{width:100%;height:100%;overflow:hidden}
.negar-table{width:100%;border-collapse:collapse;font-size:${ptToPx(t.tableSizePt)}px}
.negar-table th{background:var(--tbl-hdr-bg);color:var(--tbl-hdr-ink);font-weight:700;padding:8px 12px;border:1px solid var(--border)}
.negar-table td{padding:8px 12px;border:1px solid var(--border);background:var(--surface)}
.negar-table tbody tr:nth-child(even) td{background:var(--tbl-stripe)}
.negar-image{width:100%;height:100%;display:block}
.negar-image-placeholder{width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--surface-alt);border:1px dashed var(--border);border-radius:${radiusPx}px;color:var(--ink-muted);font-size:${ptToPx(t.captionSizePt)}px}
.negar-divider{border:0;height:3px;width:100%;border-radius:2px;margin-top:4px}
.negar-shape{width:100%;height:100%}
.negar-anchor-wrap{width:100%;height:100%;display:flex;flex-direction:column}
a{color:var(--primary);text-decoration:underline}
a.negar-slide-link{color:inherit;text-decoration:none}
a.negar-slide-link:hover{text-decoration:underline}
[data-anim-state="hidden"]{opacity:0;visibility:hidden}
[data-anim-state="visible"]{opacity:1;visibility:visible}
[data-anim-state="entering"]{visibility:visible;animation-fill-mode:both;animation-timing-function:ease-out}
[data-anim-effect="fade"].is-run{animation-name:negarFade}
[data-anim-effect="float-bottom"].is-run{animation-name:negarFloatBottom}
[data-anim-effect="float-top"].is-run{animation-name:negarFloatTop}
[data-anim-effect="float-right"].is-run{animation-name:negarFloatRight}
[data-anim-effect="float-left"].is-run{animation-name:negarFloatLeft}
[data-anim-effect="fly-bottom"].is-run{animation-name:negarFlyBottom}
[data-anim-effect="fly-top"].is-run{animation-name:negarFlyTop}
[data-anim-effect="fly-right"].is-run{animation-name:negarFlyRight}
[data-anim-effect="fly-left"].is-run{animation-name:negarFlyLeft}
@keyframes negarFade{from{opacity:0}to{opacity:1}}
@keyframes negarFloatBottom{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}
@keyframes negarFloatTop{from{opacity:0;transform:translateY(-28px)}to{opacity:1;transform:translateY(0)}}
@keyframes negarFloatRight{from{opacity:0;transform:translateX(36px)}to{opacity:1;transform:translateX(0)}}
@keyframes negarFloatLeft{from{opacity:0;transform:translateX(-36px)}to{opacity:1;transform:translateX(0)}}
@keyframes negarFlyBottom{from{opacity:1;transform:translateY(420px)}to{opacity:1;transform:translateY(0)}}
@keyframes negarFlyTop{from{opacity:1;transform:translateY(-420px)}to{opacity:1;transform:translateY(0)}}
@keyframes negarFlyRight{from{opacity:1;transform:translateX(560px)}to{opacity:1;transform:translateX(0)}}
@keyframes negarFlyLeft{from{opacity:1;transform:translateX(-560px)}to{opacity:1;transform:translateX(0)}}
@keyframes trFade{from{opacity:0}to{opacity:1}}
@keyframes trPushLeft{from{opacity:.8;transform:translateX(100%)}to{opacity:1;transform:translateX(0)}}
@keyframes trPushRight{from{opacity:.8;transform:translateX(-100%)}to{opacity:1;transform:translateX(0)}}
@keyframes trWipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes trSplit{from{clip-path:inset(0 50% 0 50%)}to{clip-path:inset(0 0 0 0)}}
.negar-controls{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:999px;background:rgba(15,14,26,.82);color:#fff;font:500 13px/1 var(--font-fa);z-index:50;backdrop-filter:blur(6px)}
.negar-controls button{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:5px 12px;cursor:pointer;font:inherit}
.negar-controls button:hover{background:rgba(109,74,255,.75)}
#negar-counter{direction:ltr;unicode-bidi:isolate;white-space:nowrap;font-variant-numeric:tabular-nums;min-width:3.5ch;text-align:center}
.negar-notes{position:fixed;right:18px;bottom:58px;max-width:460px;padding:12px 16px;border-radius:10px;background:rgba(15,14,26,.92);color:#faf7f2;font:14px/1.6 var(--font-fa);z-index:60;display:none;white-space:pre-wrap;direction:rtl}
.negar-notes.is-open{display:block}
@media print{
  @page{size:${stageW}px ${stageH}px;margin:0}
  *,*::before,*::after{animation:none !important;transition:none !important}
  html,body{width:${stageW}px;height:auto;overflow:visible;background:var(--bg);-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .negar-viewport{display:block;width:${stageW}px;height:auto;overflow:visible}
  .negar-stage{transform:none !important;box-shadow:none;width:${stageW}px;height:auto;overflow:visible;background:transparent}
  .negar-slide{position:relative !important;width:${stageW}px;height:${stageH}px;opacity:1 !important;visibility:visible !important;page-break-after:always;break-after:page;overflow:hidden}
  .negar-slide:last-child{page-break-after:auto;break-after:auto}
  .negar-controls,.negar-notes{display:none !important}
  [data-anim-state="hidden"]{opacity:1 !important;visibility:visible !important}
  body.negar-pdf-step-mode [data-anim-state="hidden"]{opacity:0 !important;visibility:hidden !important}
}
`;
}

function buildRuntimeScript(): string {
  return `
(() => {
  const dataEl = document.getElementById("negar-deck-data");
  if (!dataEl) return;
  const deckData = JSON.parse(dataEl.textContent || "{}");
  const slides = Array.from(document.querySelectorAll(".negar-slide"));
  const stage = document.querySelector(".negar-stage");
  const viewport = document.querySelector(".negar-viewport");
  const counter = document.getElementById("negar-counter");
  const notesEl = document.getElementById("negar-notes");
  const schedules = deckData.schedules || [];
  const notes = deckData.notes || [];
  const isRtl = deckData.dir === "rtl";
  const usePersianDigits = Boolean(deckData.usePersianDigits);
  const stageW = deckData.widthPx || 1280;
  const stageH = deckData.heightPx || 720;
  const persianDigitMap = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

  function fmtNum(n) {
    if (!usePersianDigits) return String(n);
    return String(n).replace(/[0-9]/g, (d) => persianDigitMap[Number(d)] || d);
  }

  let slideIdx = 0;
  let stepIdx = 0;
  let timers = [];
  let currentScale = 1;

  function clearTimers() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }

  function resize() {
    if (!stage) return;
    const vw = (viewport && viewport.clientWidth) || window.innerWidth;
    const vh = (viewport && viewport.clientHeight) || window.innerHeight;
    currentScale = Math.max(0.05, Math.min(vw / stageW, vh / stageH));
    stage.style.width = stageW + "px";
    stage.style.height = stageH + "px";
    stage.style.transform = "scale(" + currentScale + ")";
  }

  function effectKey(eff) {
    if (eff.effect === "appear") return "appear";
    if (eff.effect === "fade" && !eff.from) return "fade";
    if (eff.effect === "fade" && eff.from) return "float-" + eff.from;
    return "fly-" + (eff.from || "bottom");
  }

  function findTarget(slide, id) {
    return slide.querySelector('[data-anim-id="' + CSS.escape(id) + '"]');
  }

  function resetSlideAnims(slide, showCount) {
    const groups = schedules[Number(slide.dataset.index)] || [];
    const allEls = Array.from(slide.querySelectorAll("[data-anim-id]"));
    for (const el of allEls) {
      el.dataset.animState = "hidden";
      el.removeAttribute("data-anim-effect");
      el.classList.remove("is-run");
      el.style.animationDuration = "";
    }
    for (let g = 0; g < showCount && g < groups.length; g++) {
      for (const eff of groups[g].effects) {
        const el = findTarget(slide, eff.targetId);
        if (!el) continue;
        el.dataset.animState = "visible";
      }
    }
  }

  function playGroup(slide, group) {
    for (const eff of group.effects) {
      const el = findTarget(slide, eff.targetId);
      if (!el) continue;
      const run = () => {
        if (eff.effect === "appear" || eff.durationMs <= 0) {
          el.dataset.animState = "visible";
          el.removeAttribute("data-anim-effect");
          el.classList.remove("is-run");
          return;
        }
        el.dataset.animState = "entering";
        el.dataset.animEffect = effectKey(eff);
        el.style.animationDuration = eff.durationMs + "ms";
        el.classList.remove("is-run");
        void el.offsetWidth;
        el.classList.add("is-run");
        const endTimer = setTimeout(() => {
          el.dataset.animState = "visible";
          el.classList.remove("is-run");
        }, eff.durationMs + 20);
        timers.push(endTimer);
      };
      if (eff.startOffsetMs <= 0) {
        run();
      } else {
        timers.push(setTimeout(run, eff.startOffsetMs));
      }
    }
  }

  function updateHud() {
    if (counter) {
      counter.textContent = fmtNum(slideIdx + 1) + " / " + fmtNum(slides.length);
    }
    if (notesEl) {
      notesEl.textContent = notes[slideIdx] || "—";
    }
    const groups = schedules[slideIdx] || [];
    window.__negarState = {
      slideIndex: slideIdx,
      slideCount: slides.length,
      clickStep: stepIdx,
      totalSteps: groups.length,
    };
  }

  function captureMorphRects(slide) {
    const rects = new Map();
    if (!slide) return rects;
    const nodes = slide.querySelectorAll("[data-morph-id]");
    for (const node of nodes) {
      const id = node.getAttribute("data-morph-id");
      if (!id) continue;
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) rects.set(id, r);
    }
    return rects;
  }

  function playMorphFlip(prevRects, activeSlide, durMs) {
    if (prevRects.size === 0 || !activeSlide) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scale = Math.max(0.05, currentScale);
    const nodes = activeSlide.querySelectorAll("[data-morph-id]");
    for (const node of nodes) {
      const id = node.getAttribute("data-morph-id");
      if (!id || !prevRects.has(id)) continue;
      const oldR = prevRects.get(id);
      const newR = node.getBoundingClientRect();
      if (newR.width <= 0 || newR.height <= 0) continue;
      const dx = (oldR.left - newR.left) / scale;
      const dy = (oldR.top - newR.top) / scale;
      const sx = oldR.width / newR.width;
      const sy = oldR.height / newR.height;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
      if (typeof node.animate === "function") {
        node.style.transformOrigin = "top left";
        node.animate(
          [
            { transform: "translate(" + dx + "px," + dy + "px) scale(" + sx + "," + sy + ")" },
            { transform: "translate(0px,0px) scale(1,1)" },
          ],
          { duration: durMs, easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)" },
        );
      }
    }
  }

  function showSlide(targetIdx, showAllSteps) {
    if (slides.length === 0) return;
    clearTimers();
    const clamped = Math.max(0, Math.min(slides.length - 1, targetIdx));
    const outgoing = slides[slideIdx];
    const incoming = slides[clamped];
    const isMorph =
      outgoing && outgoing !== incoming && (incoming.dataset.transition || "none") === "morph";
    const prevMorphRects = isMorph ? captureMorphRects(outgoing) : new Map();
    slides.forEach((s, i) => {
      s.classList.toggle("is-active", i === clamped);
      s.classList.remove("is-entering");
    });
    slideIdx = clamped;
    const active = slides[slideIdx];
    const groups = schedules[slideIdx] || [];
    const trType = active.dataset.transition || "none";
    if (trType !== "none") {
      void active.offsetWidth;
      active.classList.add("is-entering");
    }
    if (isMorph) {
      const durMs =
        Number.parseInt(getComputedStyle(active).getPropertyValue("--tr-dur"), 10) || 800;
      playMorphFlip(prevMorphRects, active, durMs);
    }

    if (showAllSteps) {
      stepIdx = groups.length;
      resetSlideAnims(active, stepIdx);
    } else {
      stepIdx = 0;
      resetSlideAnims(active, 0);
      if (groups.length > 0 && groups[0].autoStart) {
        playGroup(active, groups[0]);
        stepIdx = 1;
      }
    }
    updateHud();
  }

  function next() {
    const active = slides[slideIdx];
    if (!active) return;
    const groups = schedules[slideIdx] || [];
    if (stepIdx < groups.length) {
      playGroup(active, groups[stepIdx]);
      stepIdx += 1;
      updateHud();
      return;
    }
    if (slideIdx + 1 < slides.length) {
      showSlide(slideIdx + 1, false);
    }
  }

  function prev() {
    const active = slides[slideIdx];
    if (!active) return;
    if (stepIdx > 0) {
      clearTimers();
      stepIdx -= 1;
      resetSlideAnims(active, stepIdx);
      updateHud();
      return;
    }
    if (slideIdx > 0) {
      showSlide(slideIdx - 1, true);
    }
  }

  document.getElementById("negar-next")?.addEventListener("click", (e) => { e.stopPropagation(); next(); });
  document.getElementById("negar-prev")?.addEventListener("click", (e) => { e.stopPropagation(); prev(); });
  document.getElementById("negar-notes-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    notesEl?.classList.toggle("is-open");
  });
  stage?.addEventListener("click", (e) => {
    const link = e.target && e.target.closest ? e.target.closest("a[data-goto-slide]") : null;
    if (link) {
      e.preventDefault();
      e.stopPropagation();
      const target = Number(link.getAttribute("data-goto-slide"));
      if (Number.isFinite(target)) showSlide(target, false);
      return;
    }
    if (e.target && e.target.closest && e.target.closest("a,button")) return;
    next();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter" || e.key === "PageDown") {
      e.preventDefault();
      next();
    } else if (e.key === "Backspace" || e.key === "PageUp") {
      e.preventDefault();
      prev();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (isRtl) next(); else prev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (isRtl) prev(); else next();
    } else if (e.key === "Home") {
      showSlide(0, false);
    } else if (e.key === "End") {
      showSlide(slides.length - 1, true);
    } else if (e.key === "n" || e.key === "N") {
      notesEl?.classList.toggle("is-open");
    } else if (e.key === "f" || e.key === "F") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    }
  });

  window.__negarGoToSlide = (idx) => showSlide(Number(idx) || 0, false);
  window.__negarSetStep = (slideIndex, targetStep) => {
    showSlide(Number(slideIndex) || 0, false);
    const active = slides[slideIdx];
    const groups = schedules[slideIdx] || [];
    const clampedStep = Math.max(0, Math.min(groups.length, Number(targetStep) || 0));
    clearTimers();
    stepIdx = clampedStep;
    if (active) resetSlideAnims(active, stepIdx);
    updateHud();
  };
  window.addEventListener("message", (e) => {
    const data = e.data;
    if (data && data.type === "gotoSlide" && typeof data.index === "number") {
      showSlide(data.index, false);
    } else if (data && data.type === "setStep" && typeof data.step === "number") {
      window.__negarSetStep(typeof data.index === "number" ? data.index : slideIdx, data.step);
    }
  });
  window.addEventListener("resize", resize);
  if (typeof ResizeObserver !== "undefined" && viewport) {
    new ResizeObserver(resize).observe(viewport);
  }
  resize();
  showSlide(typeof deckData.initialSlide === "number" ? deckData.initialSlide : 0, false);
})();
`;
}

/**
 * Compile a `DeckIR` into a completely offline, single-file HTML presentation
 * with Unicode Directional Isolates (ADR-0002) and PPTX-parity click/with/after
 * animation scheduling. Browser-safe: zero `node:` imports.
 */
export function renderHtml(deck: DeckIR, options: RenderHtmlOptions = {}): string {
  const { theme } = deck;
  const stageW = Math.round(theme.slideSize.widthIn * PX_PER_INCH);
  const stageH = Math.round(theme.slideSize.heightIn * PX_PER_INCH);
  const tabSize = options.tabSize ?? 4;
  const codeFontCss = `"${escapeHtml(options.codeFont ?? theme.typography.codeFont)}","JetBrains Mono","Courier New",monospace`;

  const assetsById = new Map<string, ResolvedAsset>();
  const assetsByPath = new Map<string, ResolvedAsset>();
  for (const asset of deck.assets) {
    assetsById.set(asset.id, asset);
    assetsByPath.set(asset.sourcePath, asset);
  }

  const accentPalette = [theme.colors.primary, theme.colors.secondary, theme.colors.accent];
  const schedules: ScheduledClickGroup[][] = [];
  const notes: string[] = [];

  const usePersianDigits =
    deck.metadata.digits === "persian" ||
    (deck.metadata.digits === "auto" && deck.metadata.lang === "fa");
  const totalSlides = Math.max(1, deck.slides.length);
  const logoAsset = deck.metadata.logo?.trim()
    ? (assetsById.get("deck-logo") ?? assetsByPath.get(deck.metadata.logo.trim()))
    : undefined;
  const logoDataUri =
    logoAsset?.bytes && SAFE_IMAGE_MIME_RE.test(logoAsset.mimeType)
      ? `data:${escapeHtml(logoAsset.mimeType)};base64,${bytesToBase64(logoAsset.bytes)}`
      : undefined;
  const isDeckRtl = deck.metadata.dir === "rtl";
  const marginLpx = Math.round(theme.spacing.marginLeftIn * PX_PER_INCH);
  const marginRpx = Math.round(theme.spacing.marginRightIn * PX_PER_INCH);
  const logoReservePx = Math.round(1.26 * PX_PER_INCH);

  const renderChromeText = (template: string, slideNum: number): string => {
    const expanded = expandTemplateVars(template, {
      ...(deck.metadata.title !== undefined ? { title: deck.metadata.title } : {}),
      ...(deck.metadata.subtitle !== undefined ? { subtitle: deck.metadata.subtitle } : {}),
      ...(deck.metadata.author !== undefined ? { author: deck.metadata.author } : {}),
      ...(deck.metadata.date !== undefined ? { date: deck.metadata.date } : {}),
      slide: slideNum,
      total: totalSlides,
    });
    const baseLang = isDeckRtl ? "fa-IR" : "en-US";
    const runs = convertDigitsForRuns(segmentBidiRuns(expanded, baseLang), deck.metadata.digits);
    return escapeHtml(wrapHtmlIsolates(runs, baseLang));
  };

  const slideSections = deck.slides.map((slide: SlideIR, i: number) => {
    const schedule = buildHtmlAnimationSchedule(slide.animations);
    schedules.push(schedule);
    notes.push(slide.notes ?? "");

    const animatedIds = new Set(slide.animations.map((a) => a.targetId));
    const accent = accentPalette[i % accentPalette.length] ?? theme.colors.primary;
    const trType = slide.transition?.type ?? "none";
    const trDur = slide.transition?.durationMs ?? 400;
    const trDir = slide.transition?.direction ?? "left";
    const boxesHtml = slide.boxes
      .map((box) =>
        renderBox(box, slide.dir, theme, assetsById, assetsByPath, tabSize, animatedIds),
      )
      .join("");

    let chromeHtml = "";
    if (slide.chrome) {
      const onDark = slide.chrome.onDark === true;
      const darkTextStyle = onDark ? ";color:#FAF7F2" : "";
      const darkFooterBorder = onDark ? ";border-top-color:rgba(255,255,255,0.28)" : "";
      const hasLogo = slide.chrome.logo && Boolean(logoDataUri);
      if (hasLogo && logoDataUri) {
        const logoPos = isDeckRtl ? `left:${marginLpx}px` : `right:${marginRpx}px`;
        chromeHtml += `<img class="negar-logo" src="${logoDataUri}" alt="Logo" style="${logoPos}">`;
      }
      const headerText = deck.metadata.header?.trim();
      if (slide.chrome.header && headerText) {
        const hLeft = isDeckRtl ? marginLpx + (hasLogo ? logoReservePx : 0) : marginLpx;
        const hRight = isDeckRtl ? marginRpx : marginRpx + (hasLogo ? logoReservePx : 0);
        chromeHtml += `<div class="negar-header" dir="${deck.metadata.dir}" style="left:${hLeft}px;right:${hRight}px${darkTextStyle}">${renderChromeText(headerText, i + 1)}</div>`;
      }
      const footerText = deck.metadata.footer?.trim();
      if (slide.chrome.footer && footerText) {
        chromeHtml += `<div class="negar-footer" dir="${deck.metadata.dir}" style="left:${marginLpx}px;right:${marginRpx}px${darkTextStyle}${darkFooterBorder}">${renderChromeText(footerText, i + 1)}</div>`;
      }
      if (slide.chrome.progress) {
        const pct = (((i + 1) / totalSlides) * 100).toFixed(2);
        const fillAnchor = slide.dir === "rtl" ? "right:0" : "left:0";
        const trackBg = onDark ? "background:rgba(255,255,255,0.25)" : "";
        const fillBg = onDark ? ";background:#A78BFA" : "";
        chromeHtml += `<div class="negar-progress-track" data-dir="${slide.dir}" style="${trackBg}"><div class="negar-progress-fill" style="${fillAnchor};width:${pct}%${fillBg}"></div></div>`;
      }
    }

    return (
      `<section id="slide-${i + 1}" class="negar-slide" data-index="${i}" data-layout="${escapeHtml(slide.layout)}" dir="${slide.dir}" ` +
      `data-transition="${escapeHtml(trType)}" data-tr-dir="${escapeHtml(trDir)}" ` +
      `style="--tr-dur:${trDur}ms">` +
      `<div class="negar-accent-bar" style="background:${escapeHtml(accent)};z-index:2"></div>` +
      `${chromeHtml}${boxesHtml}</section>`
    );
  });

  const bodySlides =
    slideSections.length > 0
      ? slideSections.join("")
      : `<section class="negar-slide is-active" data-index="0" dir="${deck.metadata.dir}"><div class="negar-box" style="left:60px;top:60px"><p class="negar-para">Empty deck</p></div></section>`;
  const initialSlide = Math.max(
    0,
    Math.min(Math.max(0, deck.slides.length - 1), options.initialSlide ?? 0),
  );
  const toCounterNum = (n: number): string =>
    usePersianDigits
      ? String(n).replace(
          /[0-9]/g,
          (d) => ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"][Number(d)] ?? d,
        )
      : String(n);

  const title = escapeHtml(deck.metadata.title ?? "Negar Presentation");
  const deckDataJson = safeJsonForScript({
    dir: deck.metadata.dir,
    usePersianDigits,
    initialSlide,
    widthPx: stageW,
    heightPx: stageH,
    schedules,
    notes,
  });

  return (
    `<!doctype html>\n<html lang="${deck.metadata.lang}" dir="${deck.metadata.dir}">\n` +
    `<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n` +
    `<title>${title}</title>\n<style>${buildCss(theme, codeFontCss, stageW, stageH)}</style>\n</head>\n` +
    `<body>\n<main class="negar-viewport">\n<div class="negar-stage">${bodySlides}</div>\n</main>\n` +
    `<div id="negar-notes" class="negar-notes" aria-live="polite"></div>\n` +
    `<nav class="negar-controls" aria-label="Slide controls">` +
    `<button id="negar-prev" type="button" title="Previous">◀</button>` +
    `<span id="negar-counter" dir="ltr" style="unicode-bidi:isolate">${toCounterNum(initialSlide + 1)} / ${toCounterNum(Math.max(1, deck.slides.length))}</span>` +
    `<button id="negar-next" type="button" title="Next">▶</button>` +
    `<button id="negar-notes-btn" type="button" title="Notes (N)">Notes</button>` +
    `</nav>\n` +
    `<script id="negar-deck-data" type="application/json">${deckDataJson}</script>\n` +
    `<script>${buildRuntimeScript()}</script>\n</body>\n</html>\n`
  );
}
