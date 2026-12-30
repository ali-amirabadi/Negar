import type {
  AlgorithmElement,
  ChartElement,
  CodeElement,
  DiagramElement,
  HeadingElement,
  ImageElement,
  ListElement,
  ListItem,
  MathElement,
  MemoryElement,
  Paragraph,
  QrElement,
  SlideElement,
  TableElement,
  TextElement,
} from "../ir.ts";
import type { ThemeTokens } from "../theme.ts";

export type FontKind = "persian" | "latin" | "code";

export interface TextMeasurement {
  readonly widthIn: number;
  readonly heightIn: number;
  readonly lineCount: number;
}

export interface TextMeasurer {
  measureText(text: string, fontSizePt: number, fontKind: FontKind): number;
  measureElement(element: SlideElement, maxWidthIn: number, theme: ThemeTokens): TextMeasurement;
}

const PT_PER_INCH = 72;
const PERSIAN_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const WIDE_LATIN_RE = /[MW@%#]/;
const NARROW_LATIN_RE = /[iljftI1.,:;!|'`()[\]{} ]/;
const TAB_WIDTH_SPACES = 4;

/**
 * Advance width of a string in inches using conservative font-metric heuristics
 * calibrated for Vazirmatn (Persian), Latin UI fonts, and monospace code fonts.
 * Handles tab stops (4-column grid) and wider Persian glyphs inside code literals.
 */
export function measureLineWidthIn(
  text: string,
  fontSizePt: number,
  fontKind: FontKind,
  codeAdvanceRatio = 0.6001,
): number {
  if (text.length === 0) {
    return 0;
  }
  const emIn = fontSizePt / PT_PER_INCH;

  if (fontKind === "code") {
    let cols = 0;
    let widthIn = 0;
    for (const ch of text) {
      if (ch === "\t") {
        const step = TAB_WIDTH_SPACES - (cols % TAB_WIDTH_SPACES);
        cols += step;
        widthIn += step * codeAdvanceRatio * emIn;
        continue;
      }
      if (PERSIAN_CHAR_RE.test(ch)) {
        // Persian fallback glyphs inside code strings/comments are slightly wider or equal to monospace Latin.
        cols += 1;
        widthIn += Math.max(codeAdvanceRatio, 0.58) * emIn;
      } else {
        cols += 1;
        widthIn += codeAdvanceRatio * emIn;
      }
    }
    return widthIn;
  }

  let widthEm = 0;
  for (const ch of text) {
    if (ch === "\t") {
      widthEm += 1.8;
    } else if (PERSIAN_CHAR_RE.test(ch)) {
      widthEm += fontKind === "persian" ? 0.5 : 0.52;
    } else if (WIDE_LATIN_RE.test(ch)) {
      widthEm += 0.82;
    } else if (NARROW_LATIN_RE.test(ch)) {
      widthEm += 0.3;
    } else {
      widthEm += 0.54;
    }
  }
  // Safety margin per SPEC ("Measure with safety margin").
  const safetyMargin = fontKind === "persian" ? 1.12 : 1.08;
  return widthEm * emIn * safetyMargin;
}

function unwrapLatexTextCommands(latex: string): string {
  const token = "\\text{";
  let out = "";
  let i = 0;
  while (i < latex.length) {
    const start = latex.indexOf(token, i);
    if (start === -1) {
      out += latex.slice(i);
      break;
    }
    const close = latex.indexOf("}", start + token.length);
    if (close === -1) {
      out += latex.slice(i);
      break;
    }
    out += latex.slice(i, start);
    out += latex.slice(start + token.length, close);
    i = close + 1;
  }
  return out;
}

function estimateLatexVisibleText(latex: string): string {
  // Replace LaTeX commands with rough visual symbol length while keeping Persian text intact.
  return unwrapLatexTextCommands(latex)
    .replace(/\\(frac|dfrac|tfrac|left|right|begin|end|mathrm|mathbf|mathit)\b/g, "")
    .replace(/\\[a-zA-Z]+/g, "M")
    .replace(/[{}^_]/g, "");
}

function measureMathDimensionsIn(
  latex: string,
  fontSizePt: number,
  display: boolean,
): { widthIn: number; heightIn: number; lineCount: number } {
  const emIn = fontSizePt / PT_PER_INCH;
  const trimmed = latex.trim();
  if (trimmed.length === 0) {
    return { widthIn: emIn, heightIn: emIn * 1.4, lineCount: 1 };
  }

  const rowBreaks = (trimmed.match(/\\\\/g) ?? []).length;
  const isMatrixOrCases =
    /\\begin\{(pmatrix|bmatrix|vmatrix|Bmatrix|Vmatrix|matrix|cases|aligned|align\*?)\}/.test(
      trimmed,
    );
  const hasFrac = /\\(d?frac|tfrac)\b/.test(trimmed);
  const hasBigOp = /\\(sum|prod|int|oint|bigcup|bigcap|lim)\b/.test(trimmed);
  const hasSqrt = /\\sqrt\b/.test(trimmed);

  // Measure widest row across `\\` breaks (for matrices / cases / aligned blocks).
  const rawRows = trimmed.split("\\\\");
  let widestRowIn = 0;
  for (const rawRow of rawRows) {
    const cleaned = estimateLatexVisibleText(rawRow).replaceAll("&", "   ");
    widestRowIn = Math.max(widestRowIn, measureLineWidthIn(cleaned, fontSizePt, "latin"));
  }
  const widthFactor = hasFrac ? 0.85 : 1.05;
  const widthIn = Math.max(emIn * 1.2, widestRowIn * widthFactor + (display ? 0.45 : 0.08));

  let heightIn = emIn * (display ? 1.8 : 1.45);
  const lineCount = isMatrixOrCases ? Math.max(2, rowBreaks + 1) : Math.max(1, rowBreaks + 1);
  if (isMatrixOrCases) {
    heightIn = lineCount * emIn * 1.55 + (hasFrac ? emIn * 0.9 : emIn * 0.5);
  } else {
    if (hasFrac) heightIn += emIn * (display ? 1.85 : 1.25);
    if (hasBigOp) heightIn += emIn * 0.95;
    if (hasSqrt) heightIn += emIn * 0.3;
  }

  return { widthIn, heightIn, lineCount };
}

function paragraphMetrics(
  paragraph: Paragraph,
  fontSizePt: number,
): { text: string; extraHeightIn: number } {
  let text = "";
  let extraHeightIn = 0;
  const emIn = fontSizePt / PT_PER_INCH;
  const nonEmptySpans = paragraph.spans.filter((s) => s.text.length > 0);
  const isStandaloneMath = nonEmptySpans.length === 1 && nonEmptySpans[0]?.style?.math === true;
  for (const span of paragraph.spans) {
    if (span.style?.math) {
      const m = measureMathDimensionsIn(span.text, fontSizePt, isStandaloneMath);
      // Approximate horizontal math span footprint using 'a' width (~0.54 em) characters.
      const approxChars = Math.max(1, Math.round(m.widthIn / Math.max(0.01, emIn * 0.58)));
      text += "a".repeat(approxChars);
      extraHeightIn = Math.max(extraHeightIn, Math.max(0, m.heightIn - emIn * 1.4));
    } else {
      text += span.text;
    }
  }
  return { text, extraHeightIn };
}

function paragraphText(paragraph: Paragraph): string {
  return paragraph.spans.map((s) => s.text).join("");
}

function estimateWrappedLines(
  text: string,
  maxWidthIn: number,
  fontSizePt: number,
  fontKind: FontKind,
  codeAdvanceRatio: number,
): { lineCount: number; maxLineWidthIn: number } {
  const usableWidth = Math.max(0.25, maxWidthIn);
  const hardLines = text.split("\n");
  let totalLines = 0;
  let maxLineWidthIn = 0;

  for (const hardLine of hardLines) {
    if (hardLine.length === 0) {
      totalLines += 1;
      continue;
    }
    const directWidth = measureLineWidthIn(hardLine, fontSizePt, fontKind, codeAdvanceRatio);
    maxLineWidthIn = Math.max(maxLineWidthIn, directWidth);

    if (fontKind === "code" || directWidth <= usableWidth) {
      totalLines += 1;
      continue;
    }

    const words = hardLine.split(/\s+/).filter((w) => w.length > 0);
    if (words.length === 0) {
      totalLines += 1;
      continue;
    }

    let currentLine = "";
    let linesForHard = 1;
    const spaceWidth = measureLineWidthIn(" ", fontSizePt, fontKind, codeAdvanceRatio);

    for (const word of words) {
      const candidate = currentLine.length === 0 ? word : `${currentLine} ${word}`;
      const candidateWidth = measureLineWidthIn(candidate, fontSizePt, fontKind, codeAdvanceRatio);
      if (candidateWidth <= usableWidth) {
        currentLine = candidate;
      } else if (currentLine.length === 0) {
        // Single token wider than box: wrap by approximate character count.
        const wrapped = Math.max(1, Math.ceil(candidateWidth / usableWidth));
        linesForHard += wrapped - 1;
        currentLine = word;
      } else {
        linesForHard += 1;
        const wordWidth = measureLineWidthIn(word, fontSizePt, fontKind, codeAdvanceRatio);
        if (wordWidth + spaceWidth > usableWidth) {
          linesForHard += Math.max(0, Math.ceil(wordWidth / usableWidth) - 1);
        }
        currentLine = word;
      }
    }
    totalLines += linesForHard;
  }

  return { lineCount: Math.max(1, totalLines), maxLineWidthIn };
}

function headingFontSizePt(level: HeadingElement["level"], theme: ThemeTokens): number {
  const { titleSizePt, subtitleSizePt, headingSizePt, bodySizePt } = theme.typography;
  switch (level) {
    case 1:
      return titleSizePt;
    case 2:
      return headingSizePt;
    case 3:
      return subtitleSizePt;
    default:
      return bodySizePt;
  }
}

function measureListItems(
  items: readonly ListItem[],
  maxWidthIn: number,
  depth: number,
  theme: ThemeTokens,
  codeAdvanceRatio: number,
): TextMeasurement {
  const fontSizePt = theme.typography.bodySizePt;
  const lineHeightIn = (fontSizePt / PT_PER_INCH) * theme.typography.lineHeight;
  const itemGapIn = lineHeightIn * 0.25;
  let totalHeight = 0;
  let maxWidth = 0;
  let totalLines = 0;

  for (const item of items) {
    const indent = theme.spacing.bulletIndentIn * (depth + 1);
    const available = Math.max(0.5, maxWidthIn - indent);
    const fontKind: FontKind = item.paragraph.dir === "ltr" ? "latin" : "persian";
    const metrics = paragraphMetrics(item.paragraph, fontSizePt);
    const wrapped = estimateWrappedLines(
      metrics.text,
      available,
      fontSizePt,
      fontKind,
      codeAdvanceRatio,
    );
    totalLines += wrapped.lineCount;
    totalHeight += wrapped.lineCount * lineHeightIn + metrics.extraHeightIn + itemGapIn;
    maxWidth = Math.max(maxWidth, wrapped.maxLineWidthIn + indent);

    if (item.children) {
      for (const childList of item.children) {
        const sub = measureListItems(
          childList.items,
          maxWidthIn,
          depth + 1,
          theme,
          codeAdvanceRatio,
        );
        totalHeight += sub.heightIn;
        totalLines += sub.lineCount;
        maxWidth = Math.max(maxWidth, sub.widthIn);
      }
    }
  }

  return { widthIn: maxWidth, heightIn: totalHeight, lineCount: totalLines };
}

export function createHeuristicTextMeasurer(codeAdvanceRatioOverride?: number): TextMeasurer {
  return {
    measureText(text, fontSizePt, fontKind) {
      return measureLineWidthIn(text, fontSizePt, fontKind, codeAdvanceRatioOverride ?? 0.6001);
    },
    measureElement(element, maxWidthIn, theme) {
      const codeAdvanceRatio =
        codeAdvanceRatioOverride ?? theme.typography.codeFontAdvanceRatio ?? 0.6001;
      const lineHeightFactor = theme.typography.lineHeight;

      switch (element.kind) {
        case "heading": {
          const sizePt = element.fontSizePt ?? headingFontSizePt(element.level, theme);
          const fontKind: FontKind = element.paragraph.dir === "ltr" ? "latin" : "persian";
          const wrapped = estimateWrappedLines(
            paragraphText(element.paragraph),
            maxWidthIn,
            sizePt,
            fontKind,
            codeAdvanceRatio,
          );
          return {
            widthIn: wrapped.maxLineWidthIn,
            heightIn: wrapped.lineCount * (sizePt / PT_PER_INCH) * 1.25,
            lineCount: wrapped.lineCount,
          };
        }
        case "text": {
          const textEl = element as TextElement;
          const sizePt = textEl.fontSizePt ?? theme.typography.bodySizePt;
          const lineH = (sizePt / PT_PER_INCH) * lineHeightFactor;
          let heightIn = 0;
          let widthIn = 0;
          let lineCount = 0;
          for (const para of textEl.paragraphs) {
            const fontKind: FontKind = para.dir === "ltr" ? "latin" : "persian";
            const metrics = paragraphMetrics(para, sizePt);
            const wrapped = estimateWrappedLines(
              metrics.text,
              maxWidthIn,
              sizePt,
              fontKind,
              codeAdvanceRatio,
            );
            heightIn += wrapped.lineCount * lineH + metrics.extraHeightIn;
            widthIn = Math.max(widthIn, wrapped.maxLineWidthIn);
            lineCount += wrapped.lineCount;
          }
          return { widthIn, heightIn, lineCount };
        }
        case "list": {
          const listEl = element as ListElement;
          return measureListItems(listEl.items, maxWidthIn, 0, theme, codeAdvanceRatio);
        }
        case "code": {
          const codeEl = element as CodeElement;
          const sizePt = codeEl.fontSizePt ?? theme.typography.codeSizePt;
          const lineH = (sizePt / PT_PER_INCH) * theme.typography.codeLineHeight;
          const lineCount = Math.max(1, codeEl.lines.length);
          let widest = 0;
          for (const line of codeEl.lines) {
            const w = measureLineWidthIn(line.raw, sizePt, "code", codeAdvanceRatio);
            widest = Math.max(widest, w);
          }
          const calloutReserveIn =
            codeEl.callouts && codeEl.callouts.length > 0
              ? 0.12 + codeEl.callouts.length * 0.48
              : 0;
          return {
            widthIn: widest + theme.spacing.boxPaddingIn * 2,
            heightIn: lineCount * lineH + theme.spacing.boxPaddingIn * 2 + calloutReserveIn,
            lineCount,
          };
        }
        case "table": {
          const tableEl = element as TableElement;
          const sizePt = theme.typography.tableSizePt;
          const rowCount = (tableEl.headers.length > 0 ? 1 : 0) + tableEl.rows.length;
          const colCount = Math.max(1, tableEl.headers.length, tableEl.rows[0]?.length ?? 1);
          const colWidth = Math.max(0.5, maxWidthIn / colCount);
          const rowBaseH = (sizePt / PT_PER_INCH) * 1.9;
          let heightIn = 0;
          const allRows =
            tableEl.headers.length > 0 ? [tableEl.headers, ...tableEl.rows] : tableEl.rows;
          for (const row of allRows) {
            let maxLines = 1;
            for (const cell of row) {
              for (const p of cell.paragraphs) {
                const fontKind: FontKind = p.dir === "ltr" ? "latin" : "persian";
                const metrics = paragraphMetrics(p, sizePt);
                const wrapped = estimateWrappedLines(
                  metrics.text,
                  Math.max(0.3, colWidth - 0.15),
                  sizePt,
                  fontKind,
                  codeAdvanceRatio,
                );
                const extraLines =
                  metrics.extraHeightIn / Math.max(0.01, (sizePt / PT_PER_INCH) * 1.45);
                maxLines = Math.max(maxLines, wrapped.lineCount + Math.ceil(extraLines));
              }
            }
            heightIn += Math.max(rowBaseH, maxLines * (sizePt / PT_PER_INCH) * 1.45 + 0.12);
          }
          return { widthIn: maxWidthIn, heightIn, lineCount: rowCount };
        }
        case "chart": {
          const chartEl = element as ChartElement;
          const heightIn = chartEl.title ? 3.85 : 3.45;
          return {
            widthIn: maxWidthIn,
            heightIn,
            lineCount: Math.max(1, chartEl.categories.length),
          };
        }
        case "memory": {
          const memEl = element as MemoryElement;
          const rows = Math.max(memEl.stack.length, memEl.heap.length, 2);
          const heightIn = Math.min(4.6, Math.max(2.8, 0.9 + rows * 0.72));
          return { widthIn: maxWidthIn, heightIn, lineCount: rows };
        }
        case "algorithm": {
          const algoEl = element as AlgorithmElement;
          const heightIn = algoEl.algorithmType === "mergesort" ? 3.5 : 4.2;
          return { widthIn: maxWidthIn, heightIn, lineCount: 1 };
        }
        case "qr": {
          const qrEl = element as QrElement;
          const sideIn = Math.min(maxWidthIn, 3.1);
          const heightIn = sideIn + (qrEl.label ? 0.55 : 0.15);
          return {
            widthIn: sideIn,
            heightIn,
            lineCount: 1,
          };
        }
        case "diagram": {
          const diagEl = element as DiagramElement;
          const ratio = diagEl.height / Math.max(1, diagEl.width);
          // Diagrams auto-scale inside their layout box; report a balanced nominal height.
          const heightIn = Math.min(4.0, Math.max(2.6, maxWidthIn * ratio));
          const count = (diagEl.nodes?.length ?? 0) + (diagEl.participants?.length ?? 0);
          return {
            widthIn: maxWidthIn,
            heightIn,
            lineCount: Math.max(1, count),
          };
        }
        case "image": {
          const imgEl = element as ImageElement;
          const ratio = imgEl.widthPx && imgEl.heightPx ? imgEl.widthPx / imgEl.heightPx : 16 / 9;
          const w = Math.min(maxWidthIn, 7.5);
          const h = w / Math.max(0.2, ratio);
          return { widthIn: w, heightIn: h, lineCount: 1 };
        }
        case "math": {
          const mathEl = element as MathElement;
          const sizePt = Math.max(18, theme.typography.bodySizePt + 2);
          const m = measureMathDimensionsIn(mathEl.latex, sizePt, true);
          return {
            widthIn: m.widthIn + theme.spacing.boxPaddingIn * 2,
            heightIn: m.heightIn + theme.spacing.boxPaddingIn * 2,
            lineCount: m.lineCount,
          };
        }
        case "shape":
          return { widthIn: maxWidthIn, heightIn: 0.08, lineCount: 1 };
      }
    },
  };
}
