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
import {
  convertDigitsForRuns,
  mapOutsideMath,
  normalizePersianChars,
  stripIsolates,
} from "./text-utils.ts";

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

  const normalized = mapOutsideMath(span.text, (part) => normalizePersianChars(part).text);
  const cleaned = stripIsolates(normalized);

  // Segment math and non-math separately so digits inside math stay Latin.
  const segments: Array<{ text: string; isMath: boolean }> = [];
  let buf = "";
  let i = 0;
  while (i < cleaned.length) {
    if (cleaned[i] === "\\" && cleaned[i + 1] === "$") {
      buf += "\\$";
      i += 2;
      continue;
    }
    if (cleaned[i] === "$") {
      const delim = cleaned[i + 1] === "$" ? "$$" : "$";
      const closeIdx = cleaned.indexOf(delim, i + delim.length);
      if (closeIdx !== -1) {
        if (buf.length > 0) {
          segments.push({ text: buf, isMath: false });
          buf = "";
        }
        segments.push({ text: cleaned.slice(i, closeIdx + delim.length), isMath: true });
        i = closeIdx + delim.length;
        continue;
      }
    }
    buf += cleaned[i] ?? "";
    i += 1;
  }
  if (buf.length > 0) {
    segments.push({ text: buf, isMath: false });
  }

  const allRuns = segments.flatMap((seg) => {
    if (seg.isMath) {
      return [{ text: seg.text, lang: "en-US" as const, dir: "ltr" as const }];
    }
    const rawRuns = segmentBidiRuns(seg.text, baseLang);
    return convertDigitsForRuns(rawRuns, digitsMode);
  });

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
