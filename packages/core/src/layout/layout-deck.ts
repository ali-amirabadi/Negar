import { createDiagnostic, type Diagnostic } from "../diagnostics.ts";
import type {
  DeckIR,
  DeckMetadata,
  FontRef,
  LayoutBox,
  LayoutRect,
  LayoutZone,
  OverflowInfo,
  ResolvedAsset,
  SlideChrome,
  SlideElement,
  SlideIR,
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
  const defaultEnabled = slide.layout !== "title";
  const ov = slide.chrome;
  return {
    header: Boolean(metadata.header?.trim()) && (ov?.header ?? defaultEnabled),
    footer: Boolean(metadata.footer?.trim()) && (ov?.footer ?? defaultEnabled),
    logo: Boolean(metadata.logo?.trim()) && (ov?.logo ?? defaultEnabled),
    progress: metadata.progressBar === true && (ov?.progress ?? defaultEnabled),
  };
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
      (element.kind === "image" || element.kind === "code" || element.kind === "table")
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

function layoutSlide(
  slide: ParsedSlide,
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
    layoutSlide(slide, deck.metadata, theme, measurer, diagnostics),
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
