import type { DigitsMode } from "@negar/core";
import { toPersianDigits } from "./text-utils.ts";

export interface JalaliDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface TemplateVars {
  readonly title?: string;
  readonly subtitle?: string;
  readonly author?: string;
  readonly date?: string;
  readonly slide: number;
  readonly total: number;
}

const PERSIAN_MONTH_NAMES = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

const GREGORIAN_DAYS_BEFORE_MONTH = [
  0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334,
] as const;

/**
 * Convert a Gregorian calendar date (1-based month and day) to a Jalali (Solar Hijri) date.
 * Pure, locale-independent arithmetic so output matches across Node, Windows, Linux, macOS, and browsers.
 */
export function gregorianToJalali(year: number, month: number, day: number): JalaliDate {
  let gy = year;
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = month > 2 ? gy + 1 : gy;
  const monthDays = GREGORIAN_DAYS_BEFORE_MONTH[month - 1] ?? 0;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    day +
    monthDays;
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { year: jy, month: jm, day: jd };
}

/** Format a `Date` as a Jalali date string respecting deck language and digit policy. */
export function formatJalaliDate(
  date: Date,
  lang: "fa" | "en",
  digits: DigitsMode,
  useUtc = false,
): string {
  const gy = useUtc ? date.getUTCFullYear() : date.getFullYear();
  const gm = (useUtc ? date.getUTCMonth() : date.getMonth()) + 1;
  const gd = useUtc ? date.getUTCDate() : date.getDate();
  const j = gregorianToJalali(gy, gm, gd);

  if (lang === "fa") {
    const monthName = PERSIAN_MONTH_NAMES[j.month - 1] ?? String(j.month);
    const formatted = `${j.day} ${monthName} ${j.year}`;
    return digits === "latin" ? formatted : toPersianDigits(formatted);
  }

  const formatted = `${j.year}/${String(j.month).padStart(2, "0")}/${String(j.day).padStart(2, "0")}`;
  return digits === "persian" ? toPersianDigits(formatted) : formatted;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Resolve frontmatter `date`:
 * - `"jalali"` -> current date formatted in Jalali calendar
 * - `"jalali:YYYY-MM-DD"` -> specific Gregorian date formatted in Jalali calendar (deterministic)
 * - anything else -> returned unchanged
 */
export function resolveDeckDate(
  rawDate: string | undefined,
  lang: "fa" | "en",
  digits: DigitsMode,
  now?: Date,
): string | undefined {
  if (rawDate === undefined) return undefined;
  const trimmed = rawDate.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "jalali") {
    return formatJalaliDate(now ?? new Date(), lang, digits, false);
  }
  if (lower.startsWith("jalali:")) {
    const datePart = trimmed.slice(7).trim();
    const match = ISO_DATE_RE.exec(datePart);
    if (!match) return rawDate;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return rawDate;
    }
    return formatJalaliDate(parsed, lang, digits, true);
  }
  return rawDate;
}

function mapOutsideUrls(text: string, transform: (segment: string) => string): string {
  let out = "";
  let cursor = 0;
  while (cursor < text.length) {
    const httpIdx = text.indexOf("http://", cursor);
    const httpsIdx = text.indexOf("https://", cursor);
    let nextUrl = -1;
    if (httpIdx !== -1 && httpsIdx !== -1) {
      nextUrl = Math.min(httpIdx, httpsIdx);
    } else {
      nextUrl = httpIdx !== -1 ? httpIdx : httpsIdx;
    }
    if (nextUrl === -1) {
      out += transform(text.slice(cursor));
      break;
    }
    if (nextUrl > cursor) {
      out += transform(text.slice(cursor, nextUrl));
    }
    let end = nextUrl;
    while (end < text.length) {
      const c = text[end] ?? "";
      if (
        c === " " ||
        c === "\t" ||
        c === "\n" ||
        c === ")" ||
        c === "]" ||
        c === ">" ||
        c === '"'
      ) {
        break;
      }
      end += 1;
    }
    out += text.slice(nextUrl, end);
    cursor = end;
  }
  return out;
}

/**
 * Convert paired ASCII guillemets (`<<text>>` / `<< text >>`) to Persian guillemets (`«text»`)
 * using linear `O(n)` scanning. Leaves bare `http(s)://` URLs, empty `<<>>`, and unpaired `<<` untouched.
 */
export function normalizeGuillemets(text: string): string {
  if (!text.includes("<<")) return text;
  return mapOutsideUrls(text, (segment) => {
    let out = "";
    let i = 0;
    while (i < segment.length) {
      if (segment[i] === "<" && segment[i + 1] === "<") {
        const closeIdx = segment.indexOf(">>", i + 2);
        if (closeIdx !== -1) {
          const inner = segment.slice(i + 2, closeIdx);
          const trimmed = inner.trim();
          if (
            trimmed.length > 0 &&
            !inner.includes("\n") &&
            !inner.includes("\r") &&
            !inner.includes("<<")
          ) {
            out += `«${trimmed}»`;
            i = closeIdx + 2;
            continue;
          }
        }
      }
      out += segment[i] ?? "";
      i += 1;
    }
    return out;
  });
}

const TEMPLATE_VAR_RE = /\{\{([a-zA-Z_][a-zA-Z0-9_-]*)\}\}/g;

/**
 * Expand deck template variables (`{{title}}`, `{{subtitle}}`, `{{author}}`, `{{date}}`,
 * `{{slide}}`, `{{total}}`) strictly outside bare `http(s)://` URLs.
 * Unknown tokens and unset optional variables are left verbatim.
 */
export function expandTemplateVars(text: string, vars: TemplateVars): string {
  if (!text.includes("{{")) return text;
  return mapOutsideUrls(text, (segment) =>
    segment.replace(TEMPLATE_VAR_RE, (full, rawKey: string) => {
      switch (rawKey) {
        case "title":
          return vars.title ?? full;
        case "subtitle":
          return vars.subtitle ?? full;
        case "author":
          return vars.author ?? full;
        case "date":
          return vars.date ?? full;
        case "slide":
          return String(vars.slide);
        case "total":
          return String(vars.total);
        default:
          return full;
      }
    }),
  );
}
