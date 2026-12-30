import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import type {
  DeckIR,
  DeckMetadata,
  FontRef,
  HeadingElement,
  LayoutBox,
  LayoutRect,
  LayoutZone,
  OverflowInfo,
  Paragraph,
  ResolvedAsset,
  ShapeElement,
  SlideChrome,
  SlideElement,
  SlideIR,
  TextElement,
  TextSpan,
} from "../ir.ts";
import type { ParsedDeck, ParsedSlide } from "../parser/parse-deck.ts";
import type { ThemeTokens } from "../theme.ts";
import { createHeuristicTextMeasurer, type TextMeasurer } from "./measure.ts";

/** Reserved vertical height for the top header/logo chrome band (in inches). */
export const CHROME_HEADER_BAND_IN = 0.52;
/** Reserved vertical height for the bottom footer chrome band (in inches). */
export const CHROME_FOOTER_BAND_IN = 0.44;
/** Height of the bottom progress bar (in inches). */
export const CHROME_PROGRESS_HEIGHT_IN = 0.08;

export function hasAnyDeckChrome(metadata: DeckMetadata): boolean {
  return Boolean(
    metadata.header?.trim() ||
      metadata.footer?.trim() ||
      metadata.logo?.trim() ||
      metadata.progressBar === true,
  );
}

export function resolveSlideChrome(slide: ParsedSlide, metadata: DeckMetadata): SlideChrome {
  const defaultEnabled = slide.layout !== "title" && slide.layout !== "full-bleed";
  const ov = slide.chrome;
  const header = Boolean(metadata.header?.trim()) && (ov?.header ?? defaultEnabled);
  const footer = Boolean(metadata.footer?.trim()) && (ov?.footer ?? defaultEnabled);
  const logo = Boolean(metadata.logo?.trim()) && (ov?.logo ?? defaultEnabled);
  const progress = metadata.progressBar === true && (ov?.progress ?? defaultEnabled);
  const anyEnabled = header || footer || logo || progress;
  if (slide.layout === "full-bleed" && anyEnabled) {
    return { header, footer, logo, progress, onDark: true };
  }
  return { header, footer, logo, progress };
}

export interface LayoutDeckOptions {
  readonly theme: ThemeTokens;
  readonly assets?: readonly ResolvedAsset[];
  readonly measurer?: TextMeasurer;
  readonly extraFonts?: readonly FontRef[];
}

function roundIn(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function makeOverflow(
  rect: LayoutRect,
  estimatedWidthIn: number,
  estimatedHeightIn: number,
): OverflowInfo {
  const tolerance = 0.05;
  return {
    horizontal: estimatedWidthIn > rect.w + tolerance,
    vertical: estimatedHeightIn > rect.h + tolerance,
    estimatedWidthIn: roundIn(estimatedWidthIn),
    estimatedHeightIn: roundIn(estimatedHeightIn),
    availableWidthIn: roundIn(rect.w),
    availableHeightIn: roundIn(rect.h),
  };
}

function emitOverflowDiagnostics(
  box: LayoutBox,
  slideIndex: number,
  diagnostics: Diagnostic[],
): void {
  const overflow = box.overflow;
  if (!overflow) return;
  if (overflow.vertical) {
    diagnostics.push(
      createDiagnostic(
        "NEG-LAYOUT-001",
        "warning",
        `Slide ${slideIndex + 1} (${box.element.kind}) may overflow vertically (${overflow.estimatedHeightIn} in > ${overflow.availableHeightIn} in).`,
        box.element.location,
        "Shorten the content, lower the theme font size, or split this slide.",
      ),
    );
  }
  if (overflow.horizontal && (box.element.kind === "code" || box.element.kind === "math")) {
    diagnostics.push(
      createDiagnostic(
        "NEG-LAYOUT-002",
        "warning",
        `Slide ${slideIndex + 1} ${box.element.kind} block may overflow horizontally (${overflow.estimatedWidthIn} in > ${overflow.availableWidthIn} in).`,
        box.element.location,
        box.element.kind === "math"
          ? "Split the equation across lines using aligned/cases or shorten sub-expressions."
          : "Wrap long lines or reduce codeSizePt in the theme.",
      ),
    );
  }
}

function stackElementsInRect(
  elements: readonly SlideElement[],
  zoneRect: LayoutRect,
  zone: LayoutZone,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  slideIndex: number,
  startZIndex: number,
  boxIdPrefix: string,
  diagnostics: Diagnostic[],
): LayoutBox[] {
  const boxes: LayoutBox[] = [];
  if (elements.length === 0) {
    return boxes;
  }

  const gapIn = theme.spacing.gapIn;
  const totalGaps = Math.max(0, elements.length - 1) * gapIn;
  const usableHeight = Math.max(0.2, zoneRect.h - totalGaps);
  const measured = elements.map((el) => measurer.measureElement(el, zoneRect.w, theme));

  // Allocate heights: keep fixed natural height for headings/dividers, distribute remaining space safely.
  const allocatedHeights: number[] = measured.map((m, idx) => {
    const el = elements[idx];
    if (el?.kind === "shape") {
      return 0.08;
    }
    return m.heightIn;
  });

  const totalNatural = allocatedHeights.reduce((sum, h) => sum + h, 0);
  let cursorY = zoneRect.y;

  for (let i = 0; i < elements.length; i += 1) {
    const element = elements[i];
    const measure = measured[i];
    const naturalH = allocatedHeights[i];
    if (!element || !measure || naturalH === undefined) {
      continue;
    }

    let boxH = naturalH;
    // Let a lone image/table/code block expand up to available height for balanced visuals.
    if (
      elements.length === 1 &&
      (element.kind === "image" ||
        element.kind === "code" ||
        element.kind === "table" ||
        element.kind === "chart" ||
        element.kind === "memory" ||
        element.kind === "algorithm" ||
        element.kind === "diagram")
    ) {
      boxH =
        element.kind === "image"
          ? Math.min(usableHeight, Math.max(naturalH, usableHeight * 0.85))
          : Math.max(naturalH, Math.min(usableHeight, naturalH));
    } else if (
      totalNatural > usableHeight &&
      element.kind !== "heading" &&
      element.kind !== "shape"
    ) {
      // Reserve actual remaining height on the box so overflow info reports accurately.
      const remaining = Math.max(0.3, zoneRect.y + zoneRect.h - cursorY);
      boxH = Math.min(naturalH, remaining);
    }

    const rect: LayoutRect = {
      x: roundIn(zoneRect.x),
      y: roundIn(cursorY),
      w: roundIn(zoneRect.w),
      h: roundIn(Math.max(0.08, boxH)),
    };

    const availableForOverflow: LayoutRect = {
      ...rect,
      h: roundIn(Math.max(0.08, zoneRect.y + zoneRect.h - cursorY)),
    };
    const overflow = makeOverflow(availableForOverflow, measure.widthIn, measure.heightIn);
    const hasAnyOverflow = overflow.horizontal || overflow.vertical;

    const box: LayoutBox = {
      id: `${boxIdPrefix}-box-${i + 1}`,
      rect,
      element,
      zIndex: startZIndex + i,
      zone,
      ...(hasAnyOverflow ? { overflow } : {}),
    };
    emitOverflowDiagnostics(box, slideIndex, diagnostics);
    boxes.push(box);
    cursorY += boxH + gapIn;
  }

  return boxes;
}

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;
const FULL_BLEED_SCRIM_HEX = "#0F0E1A";
const FULL_BLEED_SCRIM_OPACITY = 0.72;
const FULL_BLEED_FALLBACK_HEX = "#1E1B4B";
const FULL_BLEED_LIGHT_INK = "#FAF7F2";
const FULL_BLEED_LIGHT_MUTED = "#E2E8F0";

function usesPersianDigits(metadata: DeckMetadata): boolean {
  return metadata.digits === "persian" || (metadata.digits === "auto" && metadata.lang === "fa");
}

function formatDisplayNumber(n: number, metadata: DeckMetadata): string {
  const s = String(n);
  if (!usesPersianDigits(metadata)) return s;
  return s.replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

function pushShapeBox(
  boxes: LayoutBox[],
  id: string,
  rect: LayoutRect,
  shape: ShapeElement["shape"],
  zIndex: number,
  zone: LayoutZone,
  location: SourceLocation,
  style: { fill?: string; fillOpacity?: number; stroke?: string; strokeWidthPt?: number },
): void {
  const el: ShapeElement = {
    id,
    kind: "shape",
    shape,
    location,
    ...(style.fill !== undefined ? { fill: style.fill } : {}),
    ...(style.fillOpacity !== undefined ? { fillOpacity: style.fillOpacity } : {}),
    ...(style.stroke !== undefined ? { stroke: style.stroke } : {}),
    ...(style.strokeWidthPt !== undefined ? { strokeWidthPt: style.strokeWidthPt } : {}),
  };
  boxes.push({
    id: `${id}-box`,
    rect: { x: roundIn(rect.x), y: roundIn(rect.y), w: roundIn(rect.w), h: roundIn(rect.h) },
    element: el,
    zIndex,
    zone,
  });
}

function layoutTopHeading(
  heading: HeadingElement,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  slideIndex: number,
  slideId: string,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): { bodyY: number; bodyH: number } {
  const gapIn = theme.spacing.gapIn;
  const hMeasure = measurer.measureElement(heading, contentRect.w, theme);
  const hHeight = Math.min(contentRect.h * 0.25, Math.max(0.65, hMeasure.heightIn + 0.1));
  const hRect: LayoutRect = {
    x: roundIn(contentRect.x),
    y: roundIn(contentRect.y),
    w: roundIn(contentRect.w),
    h: roundIn(hHeight),
  };
  const overflow = makeOverflow(hRect, hMeasure.widthIn, hMeasure.heightIn);
  const hBox: LayoutBox = {
    id: `${slideId}-title`,
    rect: hRect,
    element: heading,
    zIndex: 1,
    zone: "title",
    ...(overflow.horizontal || overflow.vertical ? { overflow } : {}),
  };
  emitOverflowDiagnostics(hBox, slideIndex, diagnostics);
  boxes.push(hBox);
  return {
    bodyY: roundIn(contentRect.y + hHeight + gapIn),
    bodyH: roundIn(Math.max(0.5, contentRect.h - hHeight - gapIn)),
  };
}

function recolorSpansForDark(spans: readonly TextSpan[], color: string): TextSpan[] {
  return spans.map((span) => {
    if (span.style?.code) return span;
    return {
      ...span,
      style: { ...(span.style ?? {}), color },
    };
  });
}

function recolorElementForDark(el: SlideElement, isPrimary: boolean): SlideElement {
  const color = isPrimary ? FULL_BLEED_LIGHT_INK : FULL_BLEED_LIGHT_MUTED;
  if (el.kind === "heading") {
    return {
      ...el,
      color: FULL_BLEED_LIGHT_INK,
      fontSizePt: el.fontSizePt ?? (el.level === 1 ? 40 : 34),
      anchor: el.anchor ?? "ctr",
      paragraph: {
        ...el.paragraph,
        align: el.paragraph.align ?? "center",
        spans: recolorSpansForDark(el.paragraph.spans, FULL_BLEED_LIGHT_INK),
      },
    };
  }
  if (el.kind === "text") {
    return {
      ...el,
      color,
      fontSizePt: el.fontSizePt ?? 20,
      anchor: el.anchor ?? "ctr",
      paragraphs: el.paragraphs.map((p) => ({
        ...p,
        align: p.align ?? "center",
        spans: recolorSpansForDark(p.spans, color),
      })),
    };
  }
  if (el.kind === "list") {
    const mapItems = (items: typeof el.items): typeof el.items =>
      items.map((item) => ({
        ...item,
        paragraph: {
          ...item.paragraph,
          spans: recolorSpansForDark(item.paragraph.spans, FULL_BLEED_LIGHT_INK),
        },
        ...(item.children
          ? { children: item.children.map((c) => ({ ...c, items: mapItems(c.items) })) }
          : {}),
      }));
    return { ...el, items: mapItems(el.items) };
  }
  return el;
}

function splitSpansByPipe(spans: readonly TextSpan[]): TextSpan[][] {
  const segments: TextSpan[][] = [[]];
  for (const span of spans) {
    const current = segments[segments.length - 1];
    if (!current) continue;
    if (span.style?.code || span.style?.math || !span.text.includes("|")) {
      current.push(span);
      continue;
    }
    const parts = span.text.split("|");
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i] ?? "";
      const trimmed =
        i === 0 && parts.length > 1
          ? part.trimEnd()
          : i === parts.length - 1
            ? part.trimStart()
            : part.trim();
      if (trimmed.length > 0) {
        const target = segments[segments.length - 1];
        if (target) {
          // Drop stale BiDi runs whenever a span was sliced across `|`.
          const { runs: _runs, ...rest } = span;
          target.push({ ...rest, text: trimmed });
        }
      }
      if (i + 1 < parts.length) {
        segments.push([]);
      }
    }
  }
  return segments.filter((seg) => seg.some((s) => s.text.trim().length > 0));
}

function splitSpansOnLastNewline(spans: readonly TextSpan[]): {
  body: TextSpan[];
  tail: TextSpan[];
} | null {
  let lastSpanIdx = -1;
  let lastNlIdx = -1;
  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i];
    if (!span || span.style?.code || span.style?.math) continue;
    const idx = span.text.lastIndexOf("\n");
    if (idx !== -1) {
      lastSpanIdx = i;
      lastNlIdx = idx;
    }
  }
  if (lastSpanIdx === -1) return null;
  const target = spans[lastSpanIdx];
  if (!target) return null;
  const beforeText = target.text.slice(0, lastNlIdx).trimEnd();
  const afterText = target.text.slice(lastNlIdx + 1).trimStart();
  const { runs: _runs, ...rest } = target;
  const body = [...spans.slice(0, lastSpanIdx)];
  if (beforeText.length > 0) body.push({ ...rest, text: beforeText });
  const tail: TextSpan[] = [];
  if (afterText.length > 0) tail.push({ ...rest, text: afterText });
  tail.push(...spans.slice(lastSpanIdx + 1));
  return { body, tail };
}

function isAttributionText(spans: readonly TextSpan[]): boolean {
  const txt = spans
    .map((s) => s.text)
    .join("")
    .trim();
  return txt.startsWith("—") || txt.startsWith("–") || txt.startsWith("--");
}

function cloneSpansWithHref(spans: readonly TextSpan[], href: string, color?: string): TextSpan[] {
  return spans.map((span) => {
    const style = {
      ...(span.style ?? {}),
      href,
      ...(color !== undefined ? { color } : {}),
    };
    return { ...span, style };
  });
}

function layoutQuizSlide(
  slide: ParsedSlide,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): boolean {
  const quiz = slide.quiz;
  if (!quiz) return false;
  const heading = slide.elements.find((el) => el.kind === "heading");
  let bodyY = contentRect.y;
  let bodyH = contentRect.h;
  if (heading) {
    const top = layoutTopHeading(
      heading,
      contentRect,
      theme,
      measurer,
      slide.index,
      slide.id,
      diagnostics,
      boxes,
    );
    bodyY = top.bodyY;
    bodyH = top.bodyH;
  }

  const align = "start";
  const qEl: TextElement = {
    id: `${slide.id}-quiz-question`,
    kind: "text",
    fontSizePt: 20,
    color: theme.colors.ink,
    bold: true,
    anchor: "ctr",
    paragraphs: [
      {
        id: `${slide.id}-quiz-q-p`,
        dir: slide.dir,
        align,
        spans: [{ text: quiz.question }],
      },
    ],
    location: quiz.location,
  };
  const qMeasured = measurer.measureElement(qEl, contentRect.w - 0.5, theme);
  const qCardH = Math.min(1.4, Math.max(0.72, qMeasured.heightIn + 0.34));
  pushShapeBox(
    boxes,
    `${slide.id}-quiz-q-card`,
    { x: contentRect.x, y: bodyY, w: contentRect.w, h: qCardH },
    "rounded-rect",
    5,
    "body",
    quiz.location,
    { fill: theme.colors.surface, stroke: theme.colors.primary, strokeWidthPt: 1.5 },
  );
  boxes.push({
    id: `${slide.id}-quiz-q-box`,
    rect: {
      x: roundIn(contentRect.x + 0.25),
      y: roundIn(bodyY + 0.08),
      w: roundIn(Math.max(1, contentRect.w - 0.5)),
      h: roundIn(Math.max(0.4, qCardH - 0.16)),
    },
    element: qEl,
    zIndex: 8,
    zone: "body",
  });

  const optStartY = bodyY + qCardH + 0.18;
  const optCount = quiz.options.length;
  const revealReserve = quiz.explanation ? 1.1 : 0.62;
  const availOptH = Math.max(1.0, bodyY + bodyH - optStartY - revealReserve);
  const optGap = 0.12;
  const optH = Math.min(0.66, Math.max(0.44, (availOptH - optGap * (optCount - 1)) / optCount));
  const correctColor = "#14B8A6";
  const revealTextColor = theme.mode === "dark" ? "#5EEAD4" : "#0F766E";

  for (let i = 0; i < optCount; i += 1) {
    const optText = quiz.options[i] ?? "";
    const optY = optStartY + i * (optH + optGap);
    pushShapeBox(
      boxes,
      `${slide.id}-quiz-opt-card-${i}`,
      { x: contentRect.x, y: optY, w: contentRect.w, h: optH },
      "rounded-rect",
      6,
      "body",
      quiz.location,
      { fill: theme.colors.surface, stroke: theme.colors.border, strokeWidthPt: 1 },
    );

    if (i === quiz.answerIndex) {
      // Click-revealed highlight border & tint over the winning option.
      pushShapeBox(
        boxes,
        `${slide.id}-quiz-reveal-hl`,
        { x: contentRect.x, y: optY, w: contentRect.w, h: optH },
        "rounded-rect",
        9,
        "body",
        quiz.location,
        {
          fill: correctColor,
          fillOpacity: 0.18,
          stroke: correctColor,
          strokeWidthPt: 2.25,
        },
      );
    }

    const optEl: TextElement = {
      id: `${slide.id}-quiz-opt-${i}`,
      kind: "text",
      fontSizePt: 16,
      color: theme.colors.ink,
      anchor: "ctr",
      paragraphs: [
        {
          id: `${slide.id}-quiz-opt-p-${i}`,
          dir: slide.dir,
          align,
          spans: [{ text: optText }],
        },
      ],
      location: quiz.location,
    };
    boxes.push({
      id: `${slide.id}-quiz-opt-box-${i}`,
      rect: {
        x: roundIn(contentRect.x + 0.25),
        y: roundIn(optY + 0.04),
        w: roundIn(Math.max(1, contentRect.w - 0.5)),
        h: roundIn(Math.max(0.32, optH - 0.08)),
      },
      element: optEl,
      zIndex: 12,
      zone: "body",
    });
  }

  const revealY = optStartY + optCount * (optH + optGap) + 0.08;
  const badgeEl: TextElement = {
    id: `${slide.id}-quiz-reveal-badge`,
    kind: "text",
    fontSizePt: 15,
    bold: true,
    color: revealTextColor,
    anchor: "ctr",
    paragraphs: [
      {
        id: `${slide.id}-quiz-badge-p`,
        dir: slide.dir,
        align,
        spans: [
          {
            text:
              slide.dir === "rtl"
                ? `✓ پاسخ صحیح: ${quiz.answerLabel}`
                : `✓ Correct answer: ${quiz.answerLabel}`,
          },
        ],
      },
    ],
    location: quiz.location,
  };
  boxes.push({
    id: `${slide.id}-quiz-badge-box`,
    rect: {
      x: roundIn(contentRect.x + 0.1),
      y: roundIn(revealY),
      w: roundIn(Math.max(1, contentRect.w - 0.2)),
      h: 0.4,
    },
    element: badgeEl,
    zIndex: 15,
    zone: "body",
  });

  if (quiz.explanation) {
    const expEl: TextElement = {
      id: `${slide.id}-quiz-reveal-exp`,
      kind: "text",
      fontSizePt: 14,
      color: theme.colors.inkMuted,
      anchor: "t",
      paragraphs: [
        {
          id: `${slide.id}-quiz-exp-p`,
          dir: slide.dir,
          align,
          spans: [{ text: quiz.explanation }],
        },
      ],
      location: quiz.location,
    };
    const expY = revealY + 0.42;
    const expH = Math.max(0.45, bodyY + bodyH - expY);
    boxes.push({
      id: `${slide.id}-quiz-exp-box`,
      rect: {
        x: roundIn(contentRect.x + 0.1),
        y: roundIn(expY),
        w: roundIn(Math.max(1, contentRect.w - 0.2)),
        h: roundIn(expH),
      },
      element: expEl,
      zIndex: 15,
      zone: "body",
    });
  }
  return true;
}

function layoutComparisonSlide(
  slide: ParsedSlide,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): boolean {
  if (!slide.columnElements || slide.columnElements.length < 2) {
    diagnostics.push(
      createDiagnostic(
        "NEG-LAYOUT-003",
        "warning",
        `Slide ${slide.index + 1} uses layout=comparison without 2+ columns; falling back to content stacking.`,
        slide.location,
        "Wrap comparison sides in `::: comparison` (or `::: columns 50/50`) separated by `+++`.",
      ),
    );
    return false;
  }

  const topHeading = slide.elements.find(
    (el) =>
      el.kind === "heading" && !(slide.columnElements?.some((col) => col.includes(el)) ?? false),
  );
  let bodyY = contentRect.y;
  let bodyH = contentRect.h;
  if (topHeading && topHeading.kind === "heading") {
    const next = layoutTopHeading(
      topHeading,
      contentRect,
      theme,
      measurer,
      slide.index,
      slide.id,
      diagnostics,
      boxes,
    );
    bodyY = next.bodyY;
    bodyH = next.bodyH;
  }

  const colCount = slide.columnElements.length;
  const ratios =
    slide.columnRatios && slide.columnRatios.length === colCount
      ? slide.columnRatios
      : Array.from({ length: colCount }, () => 1);
  const totalRatio = ratios.reduce((sum, r) => sum + r, 0);
  const colGap = Math.max(theme.spacing.gapIn, 0.3);
  const availW = Math.max(1, contentRect.w - colGap * (colCount - 1));
  const colWidths = ratios.map((r) => (availW * r) / totalRatio);
  const mirrorRtl = slide.dir === "rtl" && theme.rtlMirror;
  const accents = [theme.colors.primary, theme.colors.secondary, theme.colors.accent];
  const cardPad = Math.min(0.24, theme.spacing.boxPaddingIn);
  const stripeH = 0.08;

  // In RTL decks with rtlMirror enabled, column 0 sits on the RIGHT edge; `{dir=ltr}` flips it LEFT.
  let xCursor = mirrorRtl ? contentRect.x + contentRect.w : contentRect.x;
  for (let c = 0; c < colCount; c += 1) {
    const colW = colWidths[c] ?? availW / colCount;
    const colX = mirrorRtl ? xCursor - colW : xCursor;
    const accent = accents[c % accents.length] ?? theme.colors.primary;

    pushShapeBox(
      boxes,
      `${slide.id}-cmp-card-${c}`,
      { x: colX, y: bodyY, w: colW, h: bodyH },
      "rounded-rect",
      4 + c * 20,
      c === 0 ? "col-0" : "col-1",
      slide.location,
      {
        fill: theme.colors.surface,
        stroke: theme.colors.border,
        strokeWidthPt: 1,
      },
    );
    pushShapeBox(
      boxes,
      `${slide.id}-cmp-bar-${c}`,
      { x: colX, y: bodyY, w: colW, h: stripeH },
      "rect",
      5 + c * 20,
      c === 0 ? "col-0" : "col-1",
      slide.location,
      { fill: accent },
    );

    const innerRect: LayoutRect = {
      x: roundIn(colX + cardPad),
      y: roundIn(bodyY + stripeH + cardPad),
      w: roundIn(Math.max(0.5, colW - cardPad * 2)),
      h: roundIn(Math.max(0.4, bodyH - stripeH - cardPad * 2)),
    };
    const colEls = slide.columnElements[c] ?? [];
    boxes.push(
      ...stackElementsInRect(
        colEls,
        innerRect,
        c === 0 ? "col-0" : "col-1",
        theme,
        measurer,
        slide.index,
        10 + c * 20,
        `${slide.id}-col${c}`,
        diagnostics,
      ),
    );
    xCursor = mirrorRtl ? colX - colGap : colX + colW + colGap;
  }
  return true;
}

function layoutFullBleedSlide(
  slide: ParsedSlide,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): void {
  const { widthIn, heightIn } = theme.slideSize;
  const fullRect: LayoutRect = { x: 0, y: 0, w: widthIn, h: heightIn };
  const bgImage = slide.elements.find((el) => el.kind === "image");

  if (bgImage && bgImage.kind === "image") {
    boxes.push({
      id: `${slide.id}-bg-image`,
      rect: fullRect,
      element: { ...bgImage, fit: "cover" },
      zIndex: 0,
      zone: "background",
    });
  } else {
    pushShapeBox(
      boxes,
      `${slide.id}-bg-fallback`,
      fullRect,
      "rect",
      0,
      "background",
      slide.location,
      { fill: FULL_BLEED_FALLBACK_HEX },
    );
  }

  // Dark translucent scrim guarantees >= WCAG AAA contrast for `#FAF7F2` text even over pure white photos.
  pushShapeBox(boxes, `${slide.id}-bg-scrim`, fullRect, "rect", 1, "background", slide.location, {
    fill: FULL_BLEED_SCRIM_HEX,
    fillOpacity: FULL_BLEED_SCRIM_OPACITY,
  });

  const overlayEls = slide.elements
    .filter((el) => el !== bgImage)
    .map((el, idx) => recolorElementForDark(el, idx === 0 || el.kind === "heading"));

  if (overlayEls.length === 0) return;

  const gapIn = theme.spacing.gapIn;
  const measured = overlayEls.map((el) => measurer.measureElement(el, contentRect.w, theme));
  const totalNatural =
    measured.reduce((sum, m) => sum + m.heightIn, 0) + Math.max(0, overlayEls.length - 1) * gapIn;
  const startY =
    totalNatural < contentRect.h
      ? roundIn(contentRect.y + (contentRect.h - totalNatural) / 2)
      : contentRect.y;
  const overlayRect: LayoutRect = {
    x: contentRect.x,
    y: startY,
    w: contentRect.w,
    h: roundIn(Math.max(0.5, contentRect.y + contentRect.h - startY)),
  };
  boxes.push(
    ...stackElementsInRect(
      overlayEls,
      overlayRect,
      "full",
      theme,
      measurer,
      slide.index,
      10,
      `${slide.id}-overlay`,
      diagnostics,
    ),
  );
}

function layoutQuoteSlide(
  slide: ParsedSlide,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): void {
  let bodyY = contentRect.y;
  let bodyH = contentRect.h;
  const firstEl = slide.elements[0];
  let rest = slide.elements;

  if (firstEl && firstEl.kind === "heading" && slide.elements.length >= 2) {
    const next = layoutTopHeading(
      firstEl,
      contentRect,
      theme,
      measurer,
      slide.index,
      slide.id,
      diagnostics,
      boxes,
    );
    bodyY = next.bodyY;
    bodyH = next.bodyH;
    rest = slide.elements.slice(1);
  }

  let quoteTextEl: TextElement | undefined;
  let attributionPara: Paragraph | undefined;
  const textEls = rest.filter((el): el is TextElement => el.kind === "text");

  if (textEls.length >= 2) {
    const last = textEls[textEls.length - 1];
    const lastPara = last?.paragraphs[last.paragraphs.length - 1];
    const quoteParas = textEls.slice(0, -1).flatMap((el) => el.paragraphs);
    const firstSource = textEls[0];
    if (firstSource) {
      quoteTextEl = {
        ...firstSource,
        paragraphs: quoteParas.map((p) => ({ ...p, align: p.align ?? "start" })),
      };
    }
    if (lastPara) {
      attributionPara = { ...lastPara, align: lastPara.align ?? "start" };
    }
  } else if (textEls.length === 1) {
    const only = textEls[0];
    if (only && only.paragraphs.length >= 2) {
      const last = only.paragraphs[only.paragraphs.length - 1];
      quoteTextEl = {
        ...only,
        paragraphs: only.paragraphs.slice(0, -1).map((p) => ({ ...p, align: p.align ?? "start" })),
      };
      if (last) {
        attributionPara = { ...last, align: last.align ?? "start" };
      }
    } else if (only && only.paragraphs.length === 1) {
      const onlyPara = only.paragraphs[0];
      const split = onlyPara ? splitSpansOnLastNewline(onlyPara.spans) : null;
      if (onlyPara && split && isAttributionText(split.tail)) {
        quoteTextEl = {
          ...only,
          paragraphs: [{ ...onlyPara, spans: split.body, align: onlyPara.align ?? "start" }],
        };
        attributionPara = {
          id: `${onlyPara.id}-attr`,
          dir: onlyPara.dir,
          spans: split.tail,
          align: onlyPara.align ?? "start",
        };
      } else if (onlyPara) {
        quoteTextEl = {
          ...only,
          paragraphs: [{ ...onlyPara, align: onlyPara.align ?? "start" }],
        };
      }
    }
  } else if (rest[0]) {
    boxes.push(
      ...stackElementsInRect(
        rest,
        { x: contentRect.x, y: bodyY, w: contentRect.w, h: bodyH },
        "quote",
        theme,
        measurer,
        slide.index,
        10,
        `${slide.id}-quote`,
        diagnostics,
      ),
    );
    return;
  }

  const mirrorRtl = slide.dir === "rtl" && theme.rtlMirror;
  const insetX = Math.min(0.45, contentRect.w * 0.05);
  const cardX = roundIn(contentRect.x + insetX);
  const cardW = roundIn(Math.max(2, contentRect.w - insetX * 2));
  const maxCardH = roundIn(Math.max(1.2, bodyH - 0.16));
  const quoteFontSizePt = Math.min(26, theme.typography.headingSizePt);
  const attrFontSizePt = Math.max(14, theme.typography.subtitleSizePt - 4);
  const barW = 0.1;
  const padX = 0.42;
  const padY = 0.34;
  const innerW = Math.max(1, cardW - barW - padX * 2);

  const styledQuoteEl: TextElement | undefined = quoteTextEl
    ? {
        ...quoteTextEl,
        fontSizePt: quoteFontSizePt,
        color: theme.colors.ink,
        italic: slide.dir === "ltr",
        anchor: "ctr",
      }
    : undefined;
  const styledAttrEl: TextElement | undefined = attributionPara
    ? {
        id: `${slide.id}-attr`,
        kind: "text",
        paragraphs: [attributionPara],
        fontSizePt: attrFontSizePt,
        color: theme.colors.inkMuted,
        anchor: "t",
        location: quoteTextEl?.location ?? slide.location,
      }
    : undefined;

  const qMeasure = styledQuoteEl
    ? measurer.measureElement(styledQuoteEl, innerW, theme)
    : { widthIn: 0, heightIn: 0.6, lineCount: 1 };
  const aMeasure = styledAttrEl
    ? measurer.measureElement(styledAttrEl, innerW, theme)
    : { widthIn: 0, heightIn: 0, lineCount: 0 };
  const gapQA = styledAttrEl ? 0.24 : 0;
  const markReserve = 0.64;
  const desiredCardH = markReserve + qMeasure.heightIn + gapQA + aMeasure.heightIn + padY * 2;
  const cardH = roundIn(Math.min(maxCardH, Math.max(2.1, desiredCardH)));
  const cardY = roundIn(bodyY + Math.max(0, (bodyH - cardH) / 2));

  pushShapeBox(
    boxes,
    `${slide.id}-quote-card`,
    { x: cardX, y: cardY, w: cardW, h: cardH },
    "rounded-rect",
    4,
    "quote",
    slide.location,
    { fill: theme.colors.surface, stroke: theme.colors.border, strokeWidthPt: 0.75 },
  );

  // Start-edge vertical accent bar sits on the RIGHT in RTL and LEFT in LTR.
  const barX = mirrorRtl ? cardX + cardW - barW : cardX;
  pushShapeBox(
    boxes,
    `${slide.id}-quote-bar`,
    { x: barX, y: cardY, w: barW, h: cardH },
    "rect",
    5,
    "quote",
    slide.location,
    { fill: theme.colors.primary },
  );

  const innerX = mirrorRtl ? cardX + padX : cardX + barW + padX;
  const markW = 0.75;
  const markX = mirrorRtl ? innerX + innerW - markW : innerX;
  boxes.push({
    id: `${slide.id}-quote-mark`,
    rect: { x: roundIn(markX), y: roundIn(cardY + 0.08), w: markW, h: 0.62 },
    element: {
      id: `${slide.id}-quote-mark-el`,
      kind: "text",
      paragraphs: [
        {
          id: `${slide.id}-quote-mark-p`,
          spans: [{ text: slide.dir === "rtl" ? "«" : "“" }],
          dir: slide.dir,
          align: "start",
        },
      ],
      fontSizePt: 46,
      color: theme.colors.primary,
      bold: true,
      anchor: "t",
      location: slide.location,
    },
    zIndex: 8,
    zone: "quote",
  });

  if (styledQuoteEl) {
    const qTop = roundIn(cardY + padY + 0.56);
    const maxQuoteH = Math.max(0.4, cardH - (qTop - cardY) - padY - gapQA - aMeasure.heightIn);
    const qRect: LayoutRect = {
      x: roundIn(innerX),
      y: qTop,
      w: roundIn(innerW),
      h: roundIn(Math.min(maxQuoteH, Math.max(0.5, qMeasure.heightIn + 0.12))),
    };
    const qOverflow = makeOverflow(
      { ...qRect, h: roundIn(maxQuoteH) },
      qMeasure.widthIn,
      qMeasure.heightIn,
    );
    const qBox: LayoutBox = {
      id: `${slide.id}-quote-text`,
      rect: qRect,
      element: styledQuoteEl,
      zIndex: 10,
      zone: "quote",
      ...(qOverflow.horizontal || qOverflow.vertical ? { overflow: qOverflow } : {}),
    };
    emitOverflowDiagnostics(qBox, slide.index, diagnostics);
    boxes.push(qBox);

    if (styledAttrEl) {
      const aY = roundIn(qRect.y + qRect.h + gapQA);
      const aAvailH = Math.max(0.3, cardY + cardH - padY - aY);
      const aRect: LayoutRect = {
        x: roundIn(innerX),
        y: aY,
        w: roundIn(innerW),
        h: roundIn(Math.min(aAvailH, Math.max(0.32, aMeasure.heightIn + 0.06))),
      };
      const aOverflow = makeOverflow(
        { ...aRect, h: roundIn(aAvailH) },
        aMeasure.widthIn,
        aMeasure.heightIn,
      );
      const aBox: LayoutBox = {
        id: `${slide.id}-quote-attr`,
        rect: aRect,
        element: styledAttrEl,
        zIndex: 11,
        zone: "attribution",
        ...(aOverflow.horizontal || aOverflow.vertical ? { overflow: aOverflow } : {}),
      };
      emitOverflowDiagnostics(aBox, slide.index, diagnostics);
      boxes.push(aBox);
    }
  }
}

interface TimelineStep {
  readonly id: string;
  readonly labelSpans: TextSpan[];
  readonly detailParagraphs: Paragraph[];
  readonly location: SourceLocation;
}

function extractTimelineSteps(slide: ParsedSlide, metadata: DeckMetadata): TimelineStep[] {
  const steps: TimelineStep[] = [];
  for (const el of slide.elements) {
    if (el.kind === "list") {
      for (const item of el.items) {
        const parts = splitSpansByPipe(item.paragraph.spans);
        if (parts.length >= 2) {
          const [first, ...restParts] = parts;
          const detailParas: Paragraph[] = restParts.map((spans, pIdx) => ({
            id: `${item.id}-d-${pIdx}`,
            spans:
              restParts.length >= 2 && pIdx === 0
                ? spans.map((s) => ({ ...s, style: { ...(s.style ?? {}), bold: true } }))
                : spans,
            dir: item.paragraph.dir,
            align: "center",
          }));
          steps.push({
            id: item.id,
            labelSpans: first ?? [],
            detailParagraphs: detailParas,
            location: item.location,
          });
        } else {
          steps.push({
            id: item.id,
            labelSpans: [{ text: formatDisplayNumber(steps.length + 1, metadata) }],
            detailParagraphs: [{ ...item.paragraph, align: "center" }],
            location: item.location,
          });
        }
      }
    } else if (el.kind === "text") {
      for (const p of el.paragraphs) {
        const parts = splitSpansByPipe(p.spans);
        if (parts.length >= 2) {
          const [first, ...restParts] = parts;
          steps.push({
            id: el.id,
            labelSpans: first ?? [],
            detailParagraphs: restParts.map((spans, pIdx) => ({
              id: `${p.id}-d-${pIdx}`,
              spans,
              dir: p.dir,
              align: "center",
            })),
            location: el.location,
          });
        } else {
          steps.push({
            id: el.id,
            labelSpans: [{ text: formatDisplayNumber(steps.length + 1, metadata) }],
            detailParagraphs: [{ ...p, align: "center" }],
            location: el.location,
          });
        }
      }
    }
  }
  return steps;
}

function layoutTimelineSlide(
  slide: ParsedSlide,
  metadata: DeckMetadata,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): boolean {
  const firstHeading = slide.elements[0]?.kind === "heading" ? slide.elements[0] : undefined;
  let bodyY = contentRect.y;
  let bodyH = contentRect.h;
  if (firstHeading && firstHeading.kind === "heading") {
    const next = layoutTopHeading(
      firstHeading,
      contentRect,
      theme,
      measurer,
      slide.index,
      slide.id,
      diagnostics,
      boxes,
    );
    bodyY = next.bodyY;
    bodyH = next.bodyH;
  }

  const steps = extractTimelineSteps(slide, metadata);
  if (steps.length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-LAYOUT-003",
        "warning",
        `Slide ${slide.index + 1} uses layout=timeline without any list items or paragraphs.`,
        slide.location,
        "Add bullet items like `- ۱۹۴۵ | اختراع Merge Sort` inside the timeline slide.",
      ),
    );
    return false;
  }

  const mirrorRtl = slide.dir === "rtl" && theme.rtlMirror;
  const accents = [theme.colors.primary, theme.colors.secondary, theme.colors.accent];
  const cardPad = Math.min(0.18, theme.spacing.boxPaddingIn);

  if (steps.length <= 5) {
    // Horizontal timeline: step 0 sits on the RIGHT in RTL and LEFT in LTR.
    const slotW = contentRect.w / steps.length;
    const gap = Math.min(0.22, slotW * 0.12);
    const cardW = Math.max(0.85, slotW - gap);
    const labelH = 0.56;
    const dotSize = 0.34;
    const railH = 0.05;
    const railY = roundIn(bodyY + labelH + 0.18 + dotSize / 2 - railH / 2);
    const cardY = roundIn(bodyY + labelH + 0.18 + dotSize + 0.22);
    const cardH = roundIn(Math.max(0.8, bodyY + bodyH - cardY));

    const centers = steps.map((_, idx) =>
      mirrorRtl
        ? contentRect.x + contentRect.w - slotW * (idx + 0.5)
        : contentRect.x + slotW * (idx + 0.5),
    );
    if (centers.length >= 2) {
      const minX = Math.min(...centers);
      const maxX = Math.max(...centers);
      pushShapeBox(
        boxes,
        `${slide.id}-tl-rail`,
        { x: minX, y: railY, w: maxX - minX, h: railH },
        "rect",
        4,
        "timeline",
        slide.location,
        { fill: theme.colors.border },
      );
    }

    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      const cx = centers[i];
      if (!step || cx === undefined) continue;
      const color = accents[i % accents.length] ?? theme.colors.primary;
      const colX = roundIn(cx - cardW / 2);

      // Label above node
      boxes.push({
        id: `${slide.id}-tl-label-${i}`,
        rect: { x: colX, y: roundIn(bodyY + 0.06), w: roundIn(cardW), h: labelH },
        element: {
          id: `${slide.id}-tl-label-el-${i}`,
          kind: "text",
          paragraphs: [
            {
              id: `${slide.id}-tl-label-p-${i}`,
              spans: step.labelSpans,
              dir: slide.dir,
              align: "center",
            },
          ],
          fontSizePt: 15,
          color,
          bold: true,
          anchor: "b",
          location: step.location,
        },
        zIndex: 8,
        zone: "timeline",
      });

      // Node ellipse on rail
      pushShapeBox(
        boxes,
        `${slide.id}-tl-dot-${i}`,
        {
          x: cx - dotSize / 2,
          y: railY + railH / 2 - dotSize / 2,
          w: dotSize,
          h: dotSize,
        },
        "ellipse",
        9,
        "timeline",
        step.location,
        { fill: color, stroke: theme.colors.background, strokeWidthPt: 2 },
      );

      // Step detail card below rail
      pushShapeBox(
        boxes,
        `${slide.id}-tl-card-${i}`,
        { x: colX, y: cardY, w: cardW, h: cardH },
        "rounded-rect",
        6,
        "timeline",
        step.location,
        { fill: theme.colors.surface, stroke: theme.colors.border, strokeWidthPt: 0.75 },
      );
      pushShapeBox(
        boxes,
        `${slide.id}-tl-stripe-${i}`,
        { x: colX, y: cardY, w: cardW, h: 0.06 },
        "rect",
        7,
        "timeline",
        step.location,
        { fill: color },
      );

      const detailEl: TextElement = {
        id: step.id,
        kind: "text",
        paragraphs: step.detailParagraphs,
        fontSizePt: 13.5,
        color: theme.colors.ink,
        anchor: "t",
        location: step.location,
      };
      const innerRect: LayoutRect = {
        x: roundIn(colX + cardPad),
        y: roundIn(cardY + 0.06 + cardPad),
        w: roundIn(Math.max(0.5, cardW - cardPad * 2)),
        h: roundIn(Math.max(0.4, cardH - 0.06 - cardPad * 2)),
      };
      const m = measurer.measureElement(detailEl, innerRect.w, theme);
      const ov = makeOverflow(innerRect, m.widthIn, m.heightIn);
      const detailBox: LayoutBox = {
        id: `${slide.id}-tl-body-${i}`,
        rect: innerRect,
        element: detailEl,
        zIndex: 10 + i,
        zone: "timeline",
        ...(ov.horizontal || ov.vertical ? { overflow: ov } : {}),
      };
      emitOverflowDiagnostics(detailBox, slide.index, diagnostics);
      boxes.push(detailBox);
    }
    return true;
  }

  // Vertical timeline for 6+ items: rail sits on RIGHT in RTL and LEFT in LTR.
  const rowGap = 0.14;
  const rowH = roundIn(
    Math.max(0.58, (bodyH - rowGap * Math.max(0, steps.length - 1)) / steps.length),
  );
  const labelW = 1.35;
  const railW = 0.05;
  const dotSize = 0.26;
  const railCenterX = mirrorRtl
    ? contentRect.x + contentRect.w - labelW - 0.28
    : contentRect.x + labelW + 0.28;
  const firstMidY = bodyY + rowH / 2;
  const lastMidY = bodyY + (steps.length - 1) * (rowH + rowGap) + rowH / 2;

  pushShapeBox(
    boxes,
    `${slide.id}-tl-vrail`,
    { x: railCenterX - railW / 2, y: firstMidY, w: railW, h: Math.max(0.1, lastMidY - firstMidY) },
    "rect",
    4,
    "timeline",
    slide.location,
    { fill: theme.colors.border },
  );

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    if (!step) continue;
    const color = accents[i % accents.length] ?? theme.colors.primary;
    const rowY = roundIn(bodyY + i * (rowH + rowGap));
    const labelX = mirrorRtl ? contentRect.x + contentRect.w - labelW : contentRect.x;
    const cardW = Math.max(1.5, contentRect.w - labelW - 0.62);
    const cardX = mirrorRtl ? contentRect.x : contentRect.x + labelW + 0.62;

    boxes.push({
      id: `${slide.id}-tl-vlabel-${i}`,
      rect: { x: roundIn(labelX), y: rowY, w: labelW, h: rowH },
      element: {
        id: `${slide.id}-tl-vlabel-el-${i}`,
        kind: "text",
        paragraphs: [
          {
            id: `${slide.id}-tl-vlabel-p-${i}`,
            spans: step.labelSpans,
            dir: slide.dir,
            align: "end",
          },
        ],
        fontSizePt: 13.5,
        color,
        bold: true,
        anchor: "ctr",
        location: step.location,
      },
      zIndex: 8,
      zone: "timeline",
    });

    pushShapeBox(
      boxes,
      `${slide.id}-tl-vdot-${i}`,
      { x: railCenterX - dotSize / 2, y: rowY + rowH / 2 - dotSize / 2, w: dotSize, h: dotSize },
      "ellipse",
      9,
      "timeline",
      step.location,
      { fill: color, stroke: theme.colors.background, strokeWidthPt: 2 },
    );

    pushShapeBox(
      boxes,
      `${slide.id}-tl-vcard-${i}`,
      { x: cardX, y: rowY, w: cardW, h: rowH },
      "rounded-rect",
      6,
      "timeline",
      step.location,
      { fill: theme.colors.surface, stroke: theme.colors.border, strokeWidthPt: 0.75 },
    );

    const detailEl: TextElement = {
      id: step.id,
      kind: "text",
      paragraphs: step.detailParagraphs.map((p) => ({ ...p, align: "start" })),
      fontSizePt: 13,
      color: theme.colors.ink,
      anchor: "ctr",
      location: step.location,
    };
    const innerRect: LayoutRect = {
      x: roundIn(cardX + 0.16),
      y: roundIn(rowY + 0.06),
      w: roundIn(Math.max(0.8, cardW - 0.32)),
      h: roundIn(Math.max(0.32, rowH - 0.12)),
    };
    const availableForOverflow: LayoutRect = {
      ...innerRect,
      h: roundIn(Math.max(0.32, Math.min(innerRect.h, bodyY + bodyH - innerRect.y))),
    };
    const m = measurer.measureElement(detailEl, innerRect.w, theme);
    const ov = makeOverflow(availableForOverflow, m.widthIn, m.heightIn);
    const detailBox: LayoutBox = {
      id: `${slide.id}-tl-vbody-${i}`,
      rect: innerRect,
      element: detailEl,
      zIndex: 10 + i,
      zone: "timeline",
      ...(ov.horizontal || ov.vertical ? { overflow: ov } : {}),
    };
    emitOverflowDiagnostics(detailBox, slide.index, diagnostics);
    boxes.push(detailBox);
  }
  return true;
}

function layoutTocSlide(
  slide: ParsedSlide,
  allSlides: readonly ParsedSlide[],
  metadata: DeckMetadata,
  contentRect: LayoutRect,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
  boxes: LayoutBox[],
): void {
  const existingHeading = slide.elements.find((el): el is HeadingElement => el.kind === "heading");
  const heading: HeadingElement = existingHeading ?? {
    id: `${slide.id}-auto-toc-heading`,
    kind: "heading",
    level: 2,
    paragraph: {
      id: `${slide.id}-auto-toc-heading-p`,
      spans: [{ text: slide.dir === "rtl" ? "فهرست مطالب" : "Table of Contents" }],
      dir: slide.dir,
    },
    location: slide.location,
  };
  const { bodyY, bodyH } = layoutTopHeading(
    heading,
    contentRect,
    theme,
    measurer,
    slide.index,
    slide.id,
    diagnostics,
    boxes,
  );

  const entries: Array<{ targetSlideNum: number; spans: TextSpan[]; location: SourceLocation }> =
    [];
  for (const target of allSlides) {
    if (target.layout === "title" || target.layout === "toc" || target.index === slide.index) {
      continue;
    }
    const targetHeading = target.elements.find((el): el is HeadingElement => el.kind === "heading");
    if (!targetHeading) continue;
    entries.push({
      targetSlideNum: target.index + 1,
      spans: targetHeading.paragraph.spans,
      location: targetHeading.location,
    });
  }

  if (entries.length === 0) {
    boxes.push({
      id: `${slide.id}-toc-empty`,
      rect: { x: contentRect.x, y: bodyY, w: contentRect.w, h: 0.7 },
      element: {
        id: `${slide.id}-toc-empty-el`,
        kind: "text",
        paragraphs: [
          {
            id: `${slide.id}-toc-empty-p`,
            spans: [
              {
                text:
                  slide.dir === "rtl" ? "اسلاید دارای عنوانی یافت نشد." : "No titled slides found.",
              },
            ],
            dir: slide.dir,
            align: "center",
          },
        ],
        color: theme.colors.inkMuted,
        location: slide.location,
      },
      zIndex: 10,
      zone: "toc",
    });
    return;
  }

  const mirrorRtl = slide.dir === "rtl" && theme.rtlMirror;
  const accents = [theme.colors.primary, theme.colors.secondary, theme.colors.accent];
  const useTwoCols = entries.length > 6;
  const colCount = useTwoCols ? 2 : 1;
  const colGap = 0.28;
  const rowGap = 0.14;
  const colW = colCount === 2 ? (contentRect.w - colGap) / 2 : contentRect.w;
  const rowsPerCol = Math.ceil(entries.length / colCount);
  const rawRowH = (bodyH - rowGap * Math.max(0, rowsPerCol - 1)) / Math.max(1, rowsPerCol);
  const rowH = roundIn(Math.min(0.76, Math.max(0.46, rawRowH)));
  const fontSizePt = entries.length > 8 ? 13 : 15;
  const badgeW = 0.48;
  const pageNumW = 0.56;
  const stripeW = 0.08;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) continue;
    const colIdx = Math.floor(i / rowsPerCol);
    const rowIdx = i % rowsPerCol;
    const rowX =
      colCount === 2
        ? mirrorRtl
          ? contentRect.x + contentRect.w - (colIdx + 1) * colW - colIdx * colGap
          : contentRect.x + colIdx * (colW + colGap)
        : contentRect.x;
    const rowY = roundIn(bodyY + rowIdx * (rowH + rowGap));
    const accent = accents[i % accents.length] ?? theme.colors.primary;
    const href = `#slide-${entry.targetSlideNum}`;

    pushShapeBox(
      boxes,
      `${slide.id}-toc-card-${i}`,
      { x: rowX, y: rowY, w: colW, h: rowH },
      "rounded-rect",
      4,
      "toc",
      entry.location,
      { fill: theme.colors.surface, stroke: theme.colors.border, strokeWidthPt: 0.75 },
    );

    const stripeX = mirrorRtl ? rowX + colW - stripeW : rowX;
    pushShapeBox(
      boxes,
      `${slide.id}-toc-bar-${i}`,
      { x: stripeX, y: rowY, w: stripeW, h: rowH },
      "rect",
      5,
      "toc",
      entry.location,
      { fill: accent },
    );

    const badgeX = mirrorRtl ? rowX + colW - stripeW - 0.1 - badgeW : rowX + stripeW + 0.1;
    const pageNumX = mirrorRtl ? rowX + 0.12 : rowX + colW - pageNumW - 0.12;
    const titleX = mirrorRtl ? pageNumX + pageNumW + 0.08 : badgeX + badgeW + 0.08;
    const titleW = Math.max(0.8, colW - stripeW - badgeW - pageNumW - 0.46);

    const indexText = formatDisplayNumber(i + 1, metadata);
    const targetText = formatDisplayNumber(entry.targetSlideNum, metadata);

    boxes.push({
      id: `${slide.id}-toc-badge-${i}`,
      rect: { x: roundIn(badgeX), y: rowY, w: badgeW, h: rowH },
      element: {
        id: `${slide.id}-toc-badge-el-${i}`,
        kind: "text",
        paragraphs: [
          {
            id: `${slide.id}-toc-badge-p-${i}`,
            spans: [{ text: indexText, style: { href, bold: true, color: accent } }],
            dir: slide.dir,
            align: "center",
          },
        ],
        fontSizePt: fontSizePt + 1,
        color: accent,
        bold: true,
        anchor: "ctr",
        location: entry.location,
      },
      zIndex: 10,
      zone: "toc",
    });

    const titleEl: TextElement = {
      id: `${slide.id}-toc-item-el-${i}`,
      kind: "text",
      paragraphs: [
        {
          id: `${slide.id}-toc-item-p-${i}`,
          spans: cloneSpansWithHref(entry.spans, href, theme.colors.ink),
          dir: slide.dir,
          align: "start",
        },
      ],
      fontSizePt,
      color: theme.colors.ink,
      anchor: "ctr",
      location: entry.location,
    };
    const titleRect: LayoutRect = { x: roundIn(titleX), y: rowY, w: roundIn(titleW), h: rowH };
    const availH = Math.max(0.2, Math.min(rowH, bodyY + bodyH - rowY));
    const m = measurer.measureElement(titleEl, titleW, theme);
    const ov = makeOverflow({ ...titleRect, h: roundIn(availH) }, m.widthIn, m.heightIn);
    const titleBox: LayoutBox = {
      id: `${slide.id}-toc-item-${i}`,
      rect: titleRect,
      element: titleEl,
      zIndex: 10,
      zone: "toc",
      ...(ov.horizontal || ov.vertical ? { overflow: ov } : {}),
    };
    emitOverflowDiagnostics(titleBox, slide.index, diagnostics);
    boxes.push(titleBox);

    boxes.push({
      id: `${slide.id}-toc-num-${i}`,
      rect: { x: roundIn(pageNumX), y: rowY, w: pageNumW, h: rowH },
      element: {
        id: `${slide.id}-toc-num-el-${i}`,
        kind: "text",
        paragraphs: [
          {
            id: `${slide.id}-toc-num-p-${i}`,
            spans: [{ text: targetText, style: { href, color: theme.colors.inkMuted } }],
            dir: slide.dir,
            align: "end",
          },
        ],
        fontSizePt: Math.max(11, fontSizePt - 2),
        color: theme.colors.inkMuted,
        anchor: "ctr",
        location: entry.location,
      },
      zIndex: 10,
      zone: "toc",
    });
  }
}

function layoutSlide(
  slide: ParsedSlide,
  allSlides: readonly ParsedSlide[],
  metadata: DeckMetadata,
  theme: ThemeTokens,
  measurer: TextMeasurer,
  diagnostics: Diagnostic[],
): SlideIR {
  const { widthIn, heightIn } = theme.slideSize;
  const { marginTopIn, marginRightIn, marginBottomIn, marginLeftIn, gapIn } = theme.spacing;
  const includeChrome = hasAnyDeckChrome(metadata);
  const chrome = includeChrome ? resolveSlideChrome(slide, metadata) : undefined;
  const effectiveTopIn =
    chrome && (chrome.header || chrome.logo)
      ? Math.max(marginTopIn, CHROME_HEADER_BAND_IN + 0.2)
      : marginTopIn;
  const effectiveBottomIn = chrome?.footer
    ? Math.max(
        marginBottomIn,
        CHROME_FOOTER_BAND_IN + (chrome.progress ? CHROME_PROGRESS_HEIGHT_IN + 0.1 : 0.1) + 0.18,
      )
    : chrome?.progress
      ? Math.max(marginBottomIn, CHROME_PROGRESS_HEIGHT_IN + 0.18)
      : marginBottomIn;
  const contentRect: LayoutRect = {
    x: marginLeftIn,
    y: effectiveTopIn,
    w: Math.max(1, widthIn - marginLeftIn - marginRightIn),
    h: Math.max(1, heightIn - effectiveTopIn - effectiveBottomIn),
  };

  const boxes: LayoutBox[] = [];

  if (slide.layout === "title") {
    const titleEls = slide.elements.filter((el) => el.kind === "heading");
    const subtitleEls = slide.elements.filter((el) => el.kind !== "heading");
    const titleRect: LayoutRect = {
      x: contentRect.x,
      y: roundIn(contentRect.y + contentRect.h * 0.24),
      w: contentRect.w,
      h: roundIn(contentRect.h * 0.28),
    };
    const subtitleRect: LayoutRect = {
      x: contentRect.x,
      y: roundIn(titleRect.y + titleRect.h + gapIn),
      w: contentRect.w,
      h: roundIn(contentRect.h * 0.24),
    };
    boxes.push(
      ...stackElementsInRect(
        titleEls,
        titleRect,
        "title",
        theme,
        measurer,
        slide.index,
        1,
        slide.id,
        diagnostics,
      ),
    );
    boxes.push(
      ...stackElementsInRect(
        subtitleEls,
        subtitleRect,
        "subtitle",
        theme,
        measurer,
        slide.index,
        10,
        `${slide.id}-sub`,
        diagnostics,
      ),
    );
  } else if (slide.layout === "full-bleed") {
    layoutFullBleedSlide(slide, contentRect, theme, measurer, diagnostics, boxes);
  } else if (slide.layout === "quote") {
    layoutQuoteSlide(slide, contentRect, theme, measurer, diagnostics, boxes);
  } else if (slide.layout === "toc") {
    layoutTocSlide(slide, allSlides, metadata, contentRect, theme, measurer, diagnostics, boxes);
  } else if (
    slide.layout === "quiz" &&
    layoutQuizSlide(slide, contentRect, theme, measurer, diagnostics, boxes)
  ) {
    // Quiz laid out in dedicated helper with native click-revealed answer shapes.
  } else if (
    slide.layout === "timeline" &&
    layoutTimelineSlide(slide, metadata, contentRect, theme, measurer, diagnostics, boxes)
  ) {
    // Timeline laid out in dedicated helper.
  } else if (
    slide.layout === "comparison" &&
    layoutComparisonSlide(slide, contentRect, theme, measurer, diagnostics, boxes)
  ) {
    // Comparison laid out in dedicated helper.
  } else if (
    slide.layout === "two-column" &&
    slide.columnElements &&
    slide.columnElements.length >= 2
  ) {
    const topHeading = slide.elements.find(
      (el) =>
        el.kind === "heading" && !(slide.columnElements?.some((col) => col.includes(el)) ?? false),
    );
    let bodyY = contentRect.y;
    let bodyH = contentRect.h;

    if (topHeading) {
      const hMeasure = measurer.measureElement(topHeading, contentRect.w, theme);
      const hHeight = Math.min(contentRect.h * 0.25, Math.max(0.65, hMeasure.heightIn + 0.1));
      const hRect: LayoutRect = {
        x: roundIn(contentRect.x),
        y: roundIn(contentRect.y),
        w: roundIn(contentRect.w),
        h: roundIn(hHeight),
      };
      const overflow = makeOverflow(hRect, hMeasure.widthIn, hMeasure.heightIn);
      const hBox: LayoutBox = {
        id: `${slide.id}-title`,
        rect: hRect,
        element: topHeading,
        zIndex: 1,
        zone: "title",
        ...(overflow.horizontal || overflow.vertical ? { overflow } : {}),
      };
      emitOverflowDiagnostics(hBox, slide.index, diagnostics);
      boxes.push(hBox);
      bodyY = roundIn(contentRect.y + hHeight + gapIn);
      bodyH = roundIn(Math.max(0.5, contentRect.h - hHeight - gapIn));
    }

    const colCount = slide.columnElements.length;
    const ratios =
      slide.columnRatios && slide.columnRatios.length === colCount
        ? slide.columnRatios
        : Array.from({ length: colCount }, () => 1);
    const totalRatio = ratios.reduce((sum, r) => sum + r, 0);
    const totalColGap = gapIn * (colCount - 1);
    const availW = Math.max(1, contentRect.w - totalColGap);

    const colWidths = ratios.map((r) => (availW * r) / totalRatio);
    const mirrorRtl = slide.dir === "rtl" && theme.rtlMirror;

    // In RTL decks with rtlMirror enabled, column 0 sits on the RIGHT edge.
    let xCursor = mirrorRtl ? contentRect.x + contentRect.w : contentRect.x;
    for (let c = 0; c < colCount; c += 1) {
      const colW = colWidths[c] ?? availW / colCount;
      const colX = mirrorRtl ? xCursor - colW : xCursor;
      const colRect: LayoutRect = {
        x: roundIn(colX),
        y: roundIn(bodyY),
        w: roundIn(colW),
        h: roundIn(bodyH),
      };
      const colEls = slide.columnElements[c] ?? [];
      const zone: LayoutZone = c === 0 ? "col-0" : "col-1";
      boxes.push(
        ...stackElementsInRect(
          colEls,
          colRect,
          zone,
          theme,
          measurer,
          slide.index,
          10 + c * 20,
          `${slide.id}-col${c}`,
          diagnostics,
        ),
      );
      xCursor = mirrorRtl ? colX - gapIn : colX + colW + gapIn;
    }
  } else {
    const firstEl = slide.elements[0];
    const hasTopHeading = firstEl?.kind === "heading";
    if (hasTopHeading && firstEl) {
      const hMeasure = measurer.measureElement(firstEl, contentRect.w, theme);
      const hHeight = Math.min(contentRect.h * 0.25, Math.max(0.65, hMeasure.heightIn + 0.1));
      const hRect: LayoutRect = {
        x: roundIn(contentRect.x),
        y: roundIn(contentRect.y),
        w: roundIn(contentRect.w),
        h: roundIn(hHeight),
      };
      const overflow = makeOverflow(hRect, hMeasure.widthIn, hMeasure.heightIn);
      const hBox: LayoutBox = {
        id: `${slide.id}-title`,
        rect: hRect,
        element: firstEl,
        zIndex: 1,
        zone: "title",
        ...(overflow.horizontal || overflow.vertical ? { overflow } : {}),
      };
      emitOverflowDiagnostics(hBox, slide.index, diagnostics);
      boxes.push(hBox);

      const bodyEls = slide.elements.slice(1);
      const bodyRect: LayoutRect = {
        x: roundIn(contentRect.x),
        y: roundIn(contentRect.y + hHeight + gapIn),
        w: roundIn(contentRect.w),
        h: roundIn(Math.max(0.5, contentRect.h - hHeight - gapIn)),
      };
      boxes.push(
        ...stackElementsInRect(
          bodyEls,
          bodyRect,
          "body",
          theme,
          measurer,
          slide.index,
          10,
          `${slide.id}-body`,
          diagnostics,
        ),
      );
    } else {
      boxes.push(
        ...stackElementsInRect(
          slide.elements,
          contentRect,
          "full",
          theme,
          measurer,
          slide.index,
          1,
          `${slide.id}-full`,
          diagnostics,
        ),
      );
    }
  }

  return {
    id: slide.id,
    index: slide.index,
    layout: slide.layout,
    dir: slide.dir,
    boxes,
    animations: slide.animations,
    location: slide.location,
    ...(slide.transition ? { transition: slide.transition } : {}),
    ...(slide.notes ? { notes: slide.notes } : {}),
    ...(slide.columnRatios ? { columnRatios: slide.columnRatios } : {}),
    ...(chrome ? { chrome } : {}),
  };
}

/**
 * Compute deterministic box coordinates and overflow warnings for every slide,
 * producing the canonical `DeckIR` consumed by both PPTX and HTML renderers.
 */
export function layoutDeck(deck: ParsedDeck, options: LayoutDeckOptions): DeckIR {
  const { theme } = options;
  const measurer =
    options.measurer ?? createHeuristicTextMeasurer(theme.typography.codeFontAdvanceRatio);
  const diagnostics: Diagnostic[] = [...deck.diagnostics];

  const slides: SlideIR[] = deck.slides.map((slide) =>
    layoutSlide(slide, deck.slides, deck.metadata, theme, measurer, diagnostics),
  );

  const fonts: FontRef[] = [
    { family: theme.typography.persianFont, role: "persian", weight: 400, style: "normal" },
    { family: theme.typography.latinFont, role: "latin", weight: 400, style: "normal" },
    { family: theme.typography.codeFont, role: "code", weight: 400, style: "normal" },
    ...(options.extraFonts ?? []),
  ];

  return {
    irVersion: "1",
    metadata: deck.metadata,
    theme,
    fonts,
    assets: options.assets ? [...options.assets] : [],
    slides,
    diagnostics,
  };
}
