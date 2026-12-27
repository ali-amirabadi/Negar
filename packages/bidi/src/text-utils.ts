import type { BidiLang, BidiRun, DigitsMode } from "@negar/core";
import { segmentBidiRuns } from "./segment.ts";

export const LRI = "\u2066";
export const RLI = "\u2067";
export const FSI = "\u2068";
export const PDI = "\u2069";

export const FORBIDDEN_PPTX_ISOLATES_RE = /[\u2066-\u2069]/g;
export const STANDALONE_BIDI_CONTROL_RE = /^[\u200E\u200F\u202A-\u202E]+$/;

/**
 * Wrap embedded opposite-direction runs with Unicode Directional Isolates
 * (`LRI`/`RLI` + `PDI`). **HTML output only** — strictly forbidden in PPTX (ADR-0002).
 */
export function wrapHtmlIsolates(runs: readonly BidiRun[], baseLang: BidiLang = "fa-IR"): string {
  const baseDir = baseLang === "fa-IR" ? "rtl" : "ltr";
  let out = "";
  for (const run of runs) {
    if (run.dir !== baseDir) {
      const opener = run.dir === "ltr" ? LRI : RLI;
      out += `${opener}${run.text}${PDI}`;
    } else {
      out += run.text;
    }
  }
  return out;
}

/** Convenience helper combining `segmentBidiRuns` and `wrapHtmlIsolates` for HTML output. */
export function isolateForHtml(text: string, baseLang: BidiLang = "fa-IR"): string {
  return wrapHtmlIsolates(segmentBidiRuns(text, baseLang), baseLang);
}

/** Strip Unicode isolate characters before PPTX serialization (validator still rejects any present). */
export function stripIsolates(text: string): string {
  return text.replace(FORBIDDEN_PPTX_ISOLATES_RE, "");
}

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

export function toPersianDigits(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30 && code <= 0x39) {
      out += PERSIAN_DIGITS[code - 0x30] ?? ch;
    } else if (code >= 0x0660 && code <= 0x0669) {
      // Arabic-Indic digits -> Persian digits
      out += PERSIAN_DIGITS[code - 0x0660] ?? ch;
    } else {
      out += ch;
    }
  }
  return out;
}

export function toLatinDigits(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) {
      out += String(code - 0x06f0);
    } else if (code >= 0x0660 && code <= 0x0669) {
      out += String(code - 0x0660);
    } else {
      out += ch;
    }
  }
  return out;
}

const HAS_LATIN_OR_GREEK_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF]/;

/**
 * Convert digits in prose runs respecting `DigitsMode`.
 * - `latin`: converts all Persian/Arabic-Indic prose digits to ASCII.
 * - `auto`: converts digits only in `fa-IR` runs.
 * - `persian`: converts digits in `fa-IR` runs AND in pure numeric/punctuation runs
 *   (e.g. a Persian table cell `"3"`), updating their run language to `fa-IR`, while
 *   keeping technical spans containing Latin or Greek letters (`O(1)`, `C++20`) untouched.
 */
export function convertDigitsForRuns(runs: readonly BidiRun[], mode: DigitsMode): BidiRun[] {
  return runs.map((run) => {
    if (mode === "latin") {
      return { ...run, text: toLatinDigits(run.text) };
    }
    if (run.lang === "fa-IR") {
      return { ...run, text: toPersianDigits(run.text) };
    }
    if (mode === "persian" && !HAS_LATIN_OR_GREEK_RE.test(run.text)) {
      const converted = toPersianDigits(run.text);
      if (converted !== run.text) {
        return { text: converted, lang: "fa-IR", dir: "rtl" };
      }
    }
    return { ...run };
  });
}

export interface CharNormalizationChange {
  readonly index: number;
  readonly from: string;
  readonly to: string;
}

export interface NormalizePersianResult {
  readonly text: string;
  readonly changes: CharNormalizationChange[];
}

const ARABIC_TO_PERSIAN_MAP = new Map<string, string>([
  ["\u064A", "\u06CC"], // Arabic Yeh (ي) -> Persian Yeh (ی)
  ["\u0649", "\u06CC"], // Alef Maksura (ى) -> Persian Yeh (ی)
  ["\u0643", "\u06A9"], // Arabic Kaf (ك) -> Persian Kaf (ک)
]);

/**
 * Normalize Arabic Yeh/Kaf characters to Persian forms (IR-only by default;
 * `.md` source files are modified only when the user runs `negar lint --fix`).
 */
export function normalizePersianChars(text: string): NormalizePersianResult {
  let out = "";
  const changes: CharNormalizationChange[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === undefined) continue;
    const replacement = ARABIC_TO_PERSIAN_MAP.get(ch);
    if (replacement !== undefined) {
      changes.push({ index: i, from: ch, to: replacement });
      out += replacement;
    } else {
      out += ch;
    }
  }
  return { text: out, changes };
}

/**
 * Split a prose string into alternating plain and inline/display math segments (`$...$`, `$$...$$`)
 * so normalization and digit conversion never modify math expressions.
 */
export function mapOutsideMath(text: string, transform: (segment: string) => string): string {
  let out = "";
  let buffer = "";
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length && text[i + 1] === "$") {
      buffer += "\\$";
      i += 2;
      continue;
    }
    if (ch === "$") {
      const delim = text[i + 1] === "$" ? "$$" : "$";
      const closeIdx = text.indexOf(delim, i + delim.length);
      if (closeIdx !== -1) {
        if (buffer.length > 0) {
          out += transform(buffer);
          buffer = "";
        }
        out += text.slice(i, closeIdx + delim.length);
        i = closeIdx + delim.length;
        continue;
      }
    }
    buffer += ch ?? "";
    i += 1;
  }

  if (buffer.length > 0) {
    out += transform(buffer);
  }
  return out;
}
