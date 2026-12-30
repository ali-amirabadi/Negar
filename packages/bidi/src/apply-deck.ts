import type {
  BidiLang,
  DigitsMode,
  ListElement,
  Paragraph,
  ParsedDeck,
  ResolvedDirection,
  SlideElement,
  TextSpan,
} from "@negar/core";
import { detectDirection, segmentBidiRuns } from "./segment.ts";
import { convertDigitsForRuns, normalizePersianChars, stripIsolates } from "./text-utils.ts";
import {
  expandTemplateVars,
  normalizeGuillemets,
  resolveDeckDate,
  type TemplateVars,
} from "./typography.ts";

export interface ApplyBidiOptions {
  /** Override current clock for deterministic `date: jalali` expansion in tests. */
  readonly now?: Date;
}

function dirToBaseLang(dir: ResolvedDirection): BidiLang {
  return dir === "rtl" ? "fa-IR" : "en-US";
}

function processSpan(
  span: TextSpan,
  baseLang: BidiLang,
  digitsMode: DigitsMode,
  vars: TemplateVars,
): TextSpan {
  // Never alter inline code, inline math, or raw URL autolinks (SPEC: code, math, and URLs untouched).
  if (span.style?.code) {
    return {
      ...span,
      lang: "en-US",
      dir: "ltr",
      runs: [{ text: stripIsolates(span.text), lang: "en-US", dir: "ltr" }],
    };
  }
  if (span.style?.math) {
    return {
      ...span,
      lang: "en-US",
      dir: "ltr",
      runs: [{ text: stripIsolates(span.text), lang: "en-US", dir: "ltr" }],
    };
  }
  if (span.style?.href && span.text === span.style.href) {
    return {
      ...span,
      runs: segmentBidiRuns(stripIsolates(span.text), "en-US"),
    };
  }

  // Real math spans (`style.math === true`) are already separated by `@negar/core`.
  // Any `$` remaining in prose is literal currency or unescaped `\$` text, so never re-parse `$` here.
  const expanded = expandTemplateVars(span.text, vars);
  const normalized = normalizePersianChars(expanded).text;
  const punctuated = baseLang === "fa-IR" ? normalizeGuillemets(normalized) : normalized;
  const cleaned = stripIsolates(punctuated);
  const allRuns = convertDigitsForRuns(segmentBidiRuns(cleaned, baseLang), digitsMode);

  // Coalesce adjacent runs sharing the same lang.
  const mergedRuns = allRuns.reduce<typeof allRuns>((acc, run) => {
    if (run.text.length === 0) return acc;
    const prev = acc[acc.length - 1];
    if (prev && prev.lang === run.lang) {
      prev.text += run.text;
    } else {
      acc.push({ ...run });
    }
    return acc;
  }, []);

  const finalText = mergedRuns.map((r) => r.text).join("");
  return {
    ...span,
    text: finalText,
    runs: mergedRuns,
  };
}

function processParagraph(
  paragraph: Paragraph,
  slideDir: ResolvedDirection,
  digitsMode: DigitsMode,
  vars: TemplateVars,
): Paragraph {
  const joinedText = paragraph.spans.map((s) => s.text).join("");
  const resolvedDir: ResolvedDirection =
    paragraph.dir === "auto" ? detectDirection(joinedText, slideDir) : paragraph.dir;
  const baseLang = dirToBaseLang(resolvedDir);
  return {
    ...paragraph,
    dir: resolvedDir,
    spans: paragraph.spans.map((span) => processSpan(span, baseLang, digitsMode, vars)),
  };
}

function processList(
  list: ListElement,
  slideDir: ResolvedDirection,
  digitsMode: DigitsMode,
  vars: TemplateVars,
): ListElement {
  return {
    ...list,
    items: list.items.map((item) => ({
      ...item,
      paragraph: processParagraph(item.paragraph, slideDir, digitsMode, vars),
      ...(item.children
        ? { children: item.children.map((child) => processList(child, slideDir, digitsMode, vars)) }
        : {}),
    })),
  };
}

function processElement(
  element: SlideElement,
  slideDir: ResolvedDirection,
  digitsMode: DigitsMode,
  vars: TemplateVars,
): SlideElement {
  switch (element.kind) {
    case "heading":
      return {
        ...element,
        paragraph: processParagraph(element.paragraph, slideDir, digitsMode, vars),
      };
    case "text":
      return {
        ...element,
        paragraphs: element.paragraphs.map((p) => processParagraph(p, slideDir, digitsMode, vars)),
      };
    case "list":
      return processList(element, slideDir, digitsMode, vars);
    case "table":
      return {
        ...element,
        headers: element.headers.map((cell) => ({
          ...cell,
          paragraphs: cell.paragraphs.map((p) => processParagraph(p, slideDir, digitsMode, vars)),
        })),
        rows: element.rows.map((row) =>
          row.map((cell) => ({
            ...cell,
            paragraphs: cell.paragraphs.map((p) => processParagraph(p, slideDir, digitsMode, vars)),
          })),
        ),
      };
    case "image":
      return element.caption
        ? {
            ...element,
            caption: processParagraph(element.caption, slideDir, digitsMode, vars),
          }
        : element;
    case "code":
      // Never normalize or alter code text/digits; only attach BiDi runs on Persian comment bodies
      // and normalize prose inside callout annotations.
      return {
        ...element,
        lines: element.lines.map((line) =>
          line.comment?.hasPersian
            ? {
                ...line,
                comment: {
                  ...line.comment,
                  runs: segmentBidiRuns(stripIsolates(line.comment.text), "fa-IR"),
                },
              }
            : line,
        ),
        ...(element.callouts && element.callouts.length > 0
          ? {
              callouts: element.callouts.map((c) => {
                const norm = normalizePersianChars(c.text).text;
                return {
                  ...c,
                  text: slideDir === "rtl" ? normalizeGuillemets(norm) : norm,
                };
              }),
            }
          : {}),
      };
    case "chart": {
      const normChartLabel = (s: string): string => {
        const n = normalizePersianChars(s).text;
        return slideDir === "rtl" ? normalizeGuillemets(n) : n;
      };
      return {
        ...element,
        ...(element.title !== undefined ? { title: normChartLabel(element.title) } : {}),
        categories: element.categories.map(normChartLabel),
        series: element.series.map((s) => ({
          ...s,
          name: normChartLabel(s.name),
        })),
      };
    }
    case "memory": {
      const normMem = (s: string): string => {
        const n = normalizePersianChars(s).text;
        return slideDir === "rtl" ? normalizeGuillemets(n) : n;
      };
      return {
        ...element,
        ...(element.title !== undefined ? { title: normMem(element.title) } : {}),
        heap: element.heap.map((h) => ({
          ...h,
          ...(h.label !== undefined ? { label: normMem(h.label) } : {}),
        })),
      };
    }
    case "algorithm": {
      const normAlgo = (s: string): string => {
        const n = normalizePersianChars(s).text;
        return slideDir === "rtl" ? normalizeGuillemets(n) : n;
      };
      return {
        ...element,
        ...(element.title !== undefined ? { title: normAlgo(element.title) } : {}),
        ...(element.mergeSortSteps
          ? {
              mergeSortSteps: element.mergeSortSteps.map((st) => ({
                ...st,
                label: normAlgo(st.label),
              })),
            }
          : {}),
        ...(element.bfsSteps
          ? { bfsSteps: element.bfsSteps.map((st) => ({ ...st, label: normAlgo(st.label) })) }
          : {}),
      };
    }
    case "qr": {
      if (element.label === undefined) return element;
      const n = normalizePersianChars(element.label).text;
      return {
        ...element,
        label: slideDir === "rtl" ? normalizeGuillemets(n) : n,
      };
    }
    case "diagram": {
      const normDiagLabel = (s: string): string => {
        const n = normalizePersianChars(s).text;
        return slideDir === "rtl" ? normalizeGuillemets(n) : n;
      };
      return {
        ...element,
        ...(element.groups
          ? { groups: element.groups.map((g) => ({ ...g, label: normDiagLabel(g.label) })) }
          : {}),
        ...(element.nodes
          ? { nodes: element.nodes.map((n) => ({ ...n, label: normDiagLabel(n.label) })) }
          : {}),
        ...(element.edges
          ? {
              edges: element.edges.map((e) => ({
                ...e,
                ...(e.label !== undefined ? { label: normDiagLabel(e.label) } : {}),
              })),
            }
          : {}),
        ...(element.participants
          ? {
              participants: element.participants.map((p) => ({
                ...p,
                label: normDiagLabel(p.label),
              })),
            }
          : {}),
        ...(element.messages
          ? {
              messages: element.messages.map((m) => ({
                ...m,
                ...(m.label !== undefined ? { label: normDiagLabel(m.label) } : {}),
              })),
            }
          : {}),
        ...(element.notes
          ? {
              notes: element.notes.map((n) => ({
                ...n,
                lines: n.lines.map(normDiagLabel),
              })),
            }
          : {}),
      };
    }
    case "shape":
    case "math":
      return element;
  }
}

function normalizeMetadataText(value: string | undefined, isRtl: boolean): string | undefined {
  if (value === undefined) return undefined;
  const normalized = normalizePersianChars(value).text;
  return isRtl ? normalizeGuillemets(normalized) : normalized;
}

/**
 * Apply IR-only Persian normalization (`ی`/`ک`, `<< >>` → `«»`), Jalali date and template
 * variable expansion, digit policy, direction resolution, and PPTX-safe BiDi run segmentation
 * to a `ParsedDeck`. Never mutates source `.md`, URLs, inline code, code blocks, or math expressions.
 */
export function applyBidiToDeck(deck: ParsedDeck, options: ApplyBidiOptions = {}): ParsedDeck {
  const digitsMode = deck.metadata.digits;
  const isRtl = deck.metadata.dir === "rtl";
  const metadataTitle = normalizeMetadataText(deck.metadata.title, isRtl);
  const metadataSubtitle = normalizeMetadataText(deck.metadata.subtitle, isRtl);
  const metadataAuthor = normalizeMetadataText(deck.metadata.author, isRtl);
  const metadataHeader = normalizeMetadataText(deck.metadata.header, isRtl);
  const metadataFooter = normalizeMetadataText(deck.metadata.footer, isRtl);
  const metadataDate = resolveDeckDate(
    deck.metadata.date,
    deck.metadata.lang,
    digitsMode,
    options.now,
  );
  const totalSlides = deck.slides.length;

  return {
    ...deck,
    metadata: {
      ...deck.metadata,
      ...(metadataTitle !== undefined ? { title: metadataTitle } : {}),
      ...(metadataSubtitle !== undefined ? { subtitle: metadataSubtitle } : {}),
      ...(metadataAuthor !== undefined ? { author: metadataAuthor } : {}),
      ...(metadataHeader !== undefined ? { header: metadataHeader } : {}),
      ...(metadataFooter !== undefined ? { footer: metadataFooter } : {}),
      ...(metadataDate !== undefined ? { date: metadataDate } : {}),
    },
    slides: deck.slides.map((slide, idx) => {
      const vars: TemplateVars = {
        ...(metadataTitle !== undefined ? { title: metadataTitle } : {}),
        ...(metadataSubtitle !== undefined ? { subtitle: metadataSubtitle } : {}),
        ...(metadataAuthor !== undefined ? { author: metadataAuthor } : {}),
        ...(metadataDate !== undefined ? { date: metadataDate } : {}),
        slide: idx + 1,
        total: totalSlides,
      };
      const processedElements = slide.elements.map((el) =>
        processElement(el, slide.dir, digitsMode, vars),
      );
      const processedColumns = slide.columnElements?.map((col) =>
        col.map((el) => processElement(el, slide.dir, digitsMode, vars)),
      );
      const normQuizText = (s: string): string => {
        const n = normalizePersianChars(s).text;
        return slide.dir === "rtl" ? normalizeGuillemets(n) : n;
      };
      const processedQuiz = slide.quiz
        ? {
            ...slide.quiz,
            question: normQuizText(slide.quiz.question),
            options: slide.quiz.options.map(normQuizText),
            answerLabel: normQuizText(slide.quiz.answerLabel),
            ...(slide.quiz.explanation !== undefined
              ? { explanation: normQuizText(slide.quiz.explanation) }
              : {}),
          }
        : undefined;
      return {
        ...slide,
        elements: processedElements,
        ...(processedColumns ? { columnElements: processedColumns } : {}),
        ...(processedQuiz ? { quiz: processedQuiz } : {}),
      };
    }),
  };
}
