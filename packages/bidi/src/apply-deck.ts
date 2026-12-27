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

function dirToBaseLang(dir: ResolvedDirection): BidiLang {
  return dir === "rtl" ? "fa-IR" : "en-US";
}

function processSpan(span: TextSpan, baseLang: BidiLang, digitsMode: DigitsMode): TextSpan {
  // Never alter inline code, inline math, or hyperlinks (SPEC: code, math, and URLs untouched).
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

  // Real math spans (`style.math === true`) are already separated by `@negar/core`.
  // Any `$` remaining in prose is literal currency or unescaped `\$` text, so never re-parse `$` here.
  const normalized = normalizePersianChars(span.text).text;
  const cleaned = stripIsolates(normalized);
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
): Paragraph {
  const joinedText = paragraph.spans.map((s) => s.text).join("");
  const resolvedDir: ResolvedDirection =
    paragraph.dir === "auto" ? detectDirection(joinedText, slideDir) : paragraph.dir;
  const baseLang = dirToBaseLang(resolvedDir);
  return {
    ...paragraph,
    dir: resolvedDir,
    spans: paragraph.spans.map((span) => processSpan(span, baseLang, digitsMode)),
  };
}

function processList(
  list: ListElement,
  slideDir: ResolvedDirection,
  digitsMode: DigitsMode,
): ListElement {
  return {
    ...list,
    items: list.items.map((item) => ({
      ...item,
      paragraph: processParagraph(item.paragraph, slideDir, digitsMode),
      ...(item.children
        ? { children: item.children.map((child) => processList(child, slideDir, digitsMode)) }
        : {}),
    })),
  };
}

function processElement(
  element: SlideElement,
  slideDir: ResolvedDirection,
  digitsMode: DigitsMode,
): SlideElement {
  switch (element.kind) {
    case "heading":
      return {
        ...element,
        paragraph: processParagraph(element.paragraph, slideDir, digitsMode),
      };
    case "text":
      return {
        ...element,
        paragraphs: element.paragraphs.map((p) => processParagraph(p, slideDir, digitsMode)),
      };
    case "list":
      return processList(element, slideDir, digitsMode);
    case "table":
      return {
        ...element,
        headers: element.headers.map((cell) => ({
          ...cell,
          paragraphs: cell.paragraphs.map((p) => processParagraph(p, slideDir, digitsMode)),
        })),
        rows: element.rows.map((row) =>
          row.map((cell) => ({
            ...cell,
            paragraphs: cell.paragraphs.map((p) => processParagraph(p, slideDir, digitsMode)),
          })),
        ),
      };
    case "image":
      return element.caption
        ? {
            ...element,
            caption: processParagraph(element.caption, slideDir, digitsMode),
          }
        : element;
    case "code":
      // Never normalize or alter code text/digits; only attach BiDi runs on Persian comment bodies.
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
      };
    case "shape":
    case "math":
      return element;
  }
}

/**
 * Apply IR-only Persian normalization (`ی`/`ک`), digit policy, direction resolution,
 * and PPTX-safe BiDi run segmentation to a `ParsedDeck`. Never mutates source `.md`,
 * URLs, inline code, code blocks, or math expressions.
 */
export function applyBidiToDeck(deck: ParsedDeck): ParsedDeck {
  const digitsMode = deck.metadata.digits;
  const metadataTitle = deck.metadata.title
    ? normalizePersianChars(deck.metadata.title).text
    : undefined;
  const metadataSubtitle = deck.metadata.subtitle
    ? normalizePersianChars(deck.metadata.subtitle).text
    : undefined;

  return {
    ...deck,
    metadata: {
      ...deck.metadata,
      ...(metadataTitle !== undefined ? { title: metadataTitle } : {}),
      ...(metadataSubtitle !== undefined ? { subtitle: metadataSubtitle } : {}),
    },
    slides: deck.slides.map((slide) => {
      const processedElements = slide.elements.map((el) =>
        processElement(el, slide.dir, digitsMode),
      );
      const processedColumns = slide.columnElements?.map((col) =>
        col.map((el) => processElement(el, slide.dir, digitsMode)),
      );
      return {
        ...slide,
        elements: processedElements,
        ...(processedColumns ? { columnElements: processedColumns } : {}),
      };
    }),
  };
}
