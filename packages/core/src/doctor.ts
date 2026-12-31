import { createDiagnostic, type Diagnostic } from "./diagnostics.ts";
import type { DeckIR, LayoutBox, ListItem, Paragraph, SlideElement, SlideIR } from "./ir.ts";
import { checkThemeContrast, computeContrastRatio } from "./theme.ts";

export interface SlideHealthStat {
  readonly slideNumber: number;
  readonly wordCount: number;
  readonly bulletCount: number;
  readonly estimatedSeconds: number;
}

export interface DeckHealthReport {
  readonly ok: boolean;
  readonly diagnostics: Diagnostic[];
  readonly totalWords: number;
  readonly estimatedSeconds: number;
  readonly estimatedMinutes: number;
  readonly slideStats: SlideHealthStat[];
}

const GENERIC_ALT_RE = /^(?:image|img|photo|picture|pic|figure|diagram|تصویر|عکس|شکل|نمودار)$/i;
const PERSIAN_WORD_RE = /[\u0600-\u06FF]/;

function paragraphText(p: Paragraph): string {
  return p.spans.map((s) => s.text).join(" ");
}

function countListStats(items: readonly ListItem[]): {
  faWords: number;
  enWords: number;
  bullets: number;
} {
  let faWords = 0;
  let enWords = 0;
  let bullets = 0;
  for (const item of items) {
    bullets += 1;
    const w = countWordsByLang(paragraphText(item.paragraph));
    faWords += w.fa;
    enWords += w.en;
    if (item.children) {
      for (const child of item.children) {
        const sub = countListStats(child.items);
        faWords += sub.faWords;
        enWords += sub.enWords;
        bullets += sub.bullets;
      }
    }
  }
  return { faWords, enWords, bullets };
}

function countWordsByLang(text: string): { fa: number; en: number } {
  let fa = 0;
  let en = 0;
  for (const token of text.trim().split(/\s+/)) {
    if (!token) continue;
    if (PERSIAN_WORD_RE.test(token)) fa += 1;
    else en += 1;
  }
  return { fa, en };
}

function isContentBox(box: LayoutBox): boolean {
  const el = box.element;
  if (el.kind === "shape") return false;
  if (box.zone === "background") return false;
  return true;
}

function checkSlideReadingOrder(slide: SlideIR, slideNum: number, diags: Diagnostic[]): void {
  const boxes = slide.boxes.filter(isContentBox);
  if (boxes.length < 2) return;
  const bandTol = 0.35;
  const isRtl = slide.dir === "rtl";

  for (let i = 1; i < boxes.length; i += 1) {
    const prev = boxes[i - 1];
    const cur = boxes[i];
    if (!prev || !cur) continue;
    const sameRow = Math.abs(prev.rect.y - cur.rect.y) <= bandTol;
    if (sameRow) {
      // RTL rows should progress right-to-left (x descending); LTR left-to-right (x ascending).
      const wrongHorizontal = isRtl
        ? cur.rect.x > prev.rect.x + 0.5
        : cur.rect.x + 0.5 < prev.rect.x;
      if (wrongHorizontal) {
        diags.push(
          createDiagnostic(
            "NEG-DOCTOR-004",
            "warning",
            `Slide ${slideNum}: reading order mismatch between '${prev.element.id}' and '${cur.element.id}' on a ${slide.dir.toUpperCase()} row.`,
            cur.element.location,
            isRtl
              ? "Reorder elements so RTL columns flow right-to-left."
              : "Reorder elements so LTR columns flow left-to-right.",
          ),
        );
      }
    } else if (cur.rect.y + bandTol < prev.rect.y) {
      diags.push(
        createDiagnostic(
          "NEG-DOCTOR-004",
          "warning",
          `Slide ${slideNum}: element '${cur.element.id}' appears visually above '${prev.element.id}' despite coming later in source order.`,
          cur.element.location,
          "Align Markdown element order with visual top-to-bottom reading flow.",
        ),
      );
    }
  }
}

function analyzeElement(
  el: SlideElement,
  slide: SlideIR,
  slideNum: number,
  bgHex: string,
  diags: Diagnostic[],
): { faWords: number; enWords: number; bullets: number; extraSeconds: number } {
  let faWords = 0;
  let enWords = 0;
  let bullets = 0;
  let extraSeconds = 0;

  switch (el.kind) {
    case "heading": {
      const w = countWordsByLang(paragraphText(el.paragraph));
      faWords += w.fa;
      enWords += w.en;
      if (el.color && computeContrastRatio(el.color, bgHex) < 4.5) {
        diags.push(
          createDiagnostic(
            "NEG-DOCTOR-002",
            "warning",
            `Slide ${slideNum}: heading color ${el.color} has low contrast (${computeContrastRatio(el.color, bgHex).toFixed(2)}:1) on ${bgHex}.`,
            el.location,
            "Choose a heading color with at least 4.5:1 contrast against the slide background.",
          ),
        );
      }
      break;
    }
    case "text": {
      const text = el.paragraphs.map(paragraphText).join(" ");
      const w = countWordsByLang(text);
      faWords += w.fa;
      enWords += w.en;
      if (el.color && computeContrastRatio(el.color, bgHex) < 4.5) {
        diags.push(
          createDiagnostic(
            "NEG-DOCTOR-002",
            "warning",
            `Slide ${slideNum}: text color ${el.color} has low contrast (${computeContrastRatio(el.color, bgHex).toFixed(2)}:1) on ${bgHex}.`,
            el.location,
            "Choose a text color with at least 4.5:1 contrast against the slide background.",
          ),
        );
      }
      break;
    }
    case "list": {
      const c = countListStats(el.items);
      bullets += c.bullets;
      faWords += c.faWords;
      enWords += c.enWords;
      break;
    }
    case "code": {
      extraSeconds += Math.max(8, el.lines.length * 1.6);
      if (el.callouts) {
        for (const callout of el.callouts) {
          const w = countWordsByLang(callout.text);
          faWords += w.fa;
          enWords += w.en;
        }
      }
      break;
    }
    case "math": {
      extraSeconds += 12;
      break;
    }
    case "table": {
      extraSeconds += 15 + el.rows.length * 3;
      const allText = [...el.headers, ...el.rows.flat()]
        .flatMap((c) => c.paragraphs.map(paragraphText))
        .join(" ");
      const w = countWordsByLang(allText);
      faWords += w.fa;
      enWords += w.en;
      break;
    }
    case "image": {
      const alt = el.alt.trim();
      if (alt.length === 0 || GENERIC_ALT_RE.test(alt)) {
        diags.push(
          createDiagnostic(
            "NEG-DOCTOR-003",
            "warning",
            `Slide ${slideNum}: image '${el.src}' is missing descriptive alt text (${alt.length === 0 ? "empty" : `'${alt}'`}).`,
            el.location,
            "Add descriptive Persian or English alt text inside `![توضیح دقیق تصویر](...)`.",
          ),
        );
      }
      extraSeconds += 8;
      break;
    }
    case "chart":
    case "diagram":
    case "memory":
    case "algorithm": {
      extraSeconds += 30;
      break;
    }
    case "qr": {
      extraSeconds += 10;
      break;
    }
    case "shape":
      break;
  }

  // Account for slide transition pacing lightly when full-bleed
  if (slide.layout === "full-bleed" && el.kind === "heading") {
    extraSeconds += 2;
  }
  return { faWords, enWords, bullets, extraSeconds };
}

/**
 * Pure `Deck IR` health check (`negar doctor`) auditing overflow, slide crowding, WCAG AA
 * contrast, missing image alt text, RTL/LTR reading order, and estimated talk time.
 * Every finding carries `file:line:column` and a suggested fix. Browser-safe: zero `node:` imports.
 */
export function analyzeDeckHealth(ir: DeckIR): DeckHealthReport {
  const diagnostics: Diagnostic[] = [
    ...checkThemeContrast(ir.theme, { file: ir.metadata.theme, line: 1, column: 1 }),
  ];
  const slideStats: SlideHealthStat[] = [];
  let totalWords = 0;
  let totalSeconds = 0;

  for (let idx = 0; idx < ir.slides.length; idx += 1) {
    const slide = ir.slides[idx];
    if (!slide) continue;
    const slideNum = idx + 1;
    const bgHex = slide.layout === "full-bleed" ? "#1E1B4B" : ir.theme.colors.background;
    let faWords = 0;
    let enWords = 0;
    let bulletCount = 0;
    let extraSeconds = 8; // Base pacing per slide

    const contentBoxes = slide.boxes.filter(isContentBox);
    if (contentBoxes.length > 6) {
      diagnostics.push(
        createDiagnostic(
          "NEG-DOCTOR-001",
          "warning",
          `Slide ${slideNum} is crowded (${contentBoxes.length} content elements; recommended max 6).`,
          slide.location,
          "Split this slide into two slides separated by `---`.",
        ),
      );
    }

    for (const box of slide.boxes) {
      if (box.overflow && (box.overflow.horizontal || box.overflow.vertical)) {
        diagnostics.push(
          createDiagnostic(
            "NEG-DOCTOR-001",
            "warning",
            `Slide ${slideNum}: element '${box.element.id}' overflows its layout box.`,
            box.element.location,
            "Shorten text, lower font size slightly, or split content across two slides.",
          ),
        );
      }
      const stat = analyzeElement(box.element, slide, slideNum, bgHex, diagnostics);
      faWords += stat.faWords;
      enWords += stat.enWords;
      bulletCount += stat.bullets;
      extraSeconds += stat.extraSeconds;
    }

    const slideWords = faWords + enWords;
    if (slideWords > 90) {
      diagnostics.push(
        createDiagnostic(
          "NEG-DOCTOR-001",
          "warning",
          `Slide ${slideNum} has high word density (${slideWords} words; recommended max 90).`,
          slide.location,
          "Trim prose to concise bullets or move extra explanation into `::: notes`.",
        ),
      );
    }
    if (bulletCount > 6) {
      diagnostics.push(
        createDiagnostic(
          "NEG-DOCTOR-001",
          "warning",
          `Slide ${slideNum} has too many bullets (${bulletCount}; recommended max 6).`,
          slide.location,
          "Group bullets into two slides for easier audience scanning.",
        ),
      );
    }

    checkSlideReadingOrder(slide, slideNum, diagnostics);

    let notesSeconds = 0;
    if (slide.notes) {
      const nw = countWordsByLang(slide.notes);
      notesSeconds = ((nw.fa + nw.en) / 130) * 60;
    }
    const proseSeconds = (faWords / 120 + enWords / 140) * 60;
    const estSeconds = Math.round(proseSeconds + extraSeconds + notesSeconds);
    if (estSeconds > 180) {
      diagnostics.push(
        createDiagnostic(
          "NEG-DOCTOR-005",
          "info",
          `Slide ${slideNum} estimated talk time is ~${Math.ceil(estSeconds / 60)} min (${estSeconds} s), which exceeds the 3-minute pacing guideline.`,
          slide.location,
          "Consider splitting dense content or adding a checkpoint slide.",
        ),
      );
    }

    totalWords += slideWords;
    totalSeconds += estSeconds;
    slideStats.push({
      slideNumber: slideNum,
      wordCount: slideWords,
      bulletCount,
      estimatedSeconds: estSeconds,
    });
  }

  return {
    ok: !diagnostics.some((d) => d.severity === "error"),
    diagnostics,
    totalWords,
    estimatedSeconds: totalSeconds,
    estimatedMinutes: Math.max(1, Math.round((totalSeconds / 60) * 10) / 10),
    slideStats,
  };
}
