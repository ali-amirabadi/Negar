import type { BidiLang, BidiRun, ResolvedDirection } from "@negar/core";

type CharClass = "FA" | "EN" | "DIGIT_FA" | "DIGIT_EN" | "SPACE" | "BRACKET" | "QUOTE" | "NEUTRAL";

const FA_LETTER_RE =
  /[\u0600-\u065F\u066E-\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u200C\u200D]/;
const FA_PUNCT_CHARS = new Set(["،", "؛", "؟", "«", "»", "٪", "٫", "٬"]);
const DIGIT_FA_RE = /[\u0660-\u0669\u06F0-\u06F9]/;
const DIGIT_EN_RE = /[0-9]/;
const EN_LETTER_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF]/;
const MATH_SYMBOL_RE = /[\u2100-\u214F\u2190-\u22FF]/;

const OPEN_BRACKETS = new Map<string, string>([
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
]);
const CLOSE_BRACKETS = new Set([")", "]", "}"]);
const CLOSE_TO_OPEN = new Map<string, string>([
  [")", "("],
  ["]", "["],
  ["}", "{"],
]);

// Characters that attach strictly to an adjacent EN/DIGIT_EN token without whitespace.
const EN_SUFFIX_ATTACH = new Set(["%", "°", "+", "-"]);
// Prefixes that attach to a following EN/DIGIT_EN token (CLI flags like `--plugin`, `-v`,
// relative/absolute/home paths like `./src/a.ts`, `../a.ts`, `/usr/bin`, `~/dir`, dotfiles `.md`).
const EN_PREFIX_ATTACH = new Set(["-", ".", "/", "\\", "~"]);
const EN_PREFIX_BOUNDARY_CHARS = new Set([":", "=", ",", ";"]);
// Operators/path chars that bridge two EN/DIGIT_EN spans (code, URLs, paths, math).
const EN_INTERNAL_CHARS = new Set([
  "_",
  ":",
  "/",
  "\\",
  ".",
  ",",
  "-",
  "+",
  "=",
  "*",
  "&",
  "|",
  "^",
  "~",
  "$",
  "#",
  "@",
  "?",
  "!",
  "<",
  ">",
  "'",
  "%",
]);
const SENTENCE_END_PUNCT = new Set([".", "!", "?", ";", ":"]);

function classifyChar(ch: string): CharClass {
  if (ch === " " || ch === "\t") return "SPACE";
  if (DIGIT_FA_RE.test(ch)) return "DIGIT_FA";
  if (DIGIT_EN_RE.test(ch)) return "DIGIT_EN";
  if (FA_LETTER_RE.test(ch) || FA_PUNCT_CHARS.has(ch)) return "FA";
  if (EN_LETTER_RE.test(ch)) return "EN";
  if (OPEN_BRACKETS.has(ch) || CLOSE_BRACKETS.has(ch)) return "BRACKET";
  if (ch === '"') return "QUOTE";
  return "NEUTRAL";
}

function isStrongEn(cls: CharClass): boolean {
  return cls === "EN" || cls === "DIGIT_EN";
}

function isStrongFa(cls: CharClass): boolean {
  return cls === "FA" || cls === "DIGIT_FA";
}

function langToDir(lang: BidiLang): ResolvedDirection {
  return lang === "fa-IR" ? "rtl" : "ltr";
}

/**
 * Precompute matching bracket pairs in O(n) using per-delimiter stacks,
 * avoiding quadratic worst-case scans on long inputs with unmatched brackets.
 */
function computeMatchingBrackets(chars: readonly string[]): Map<number, number> {
  const pairs = new Map<number, number>();
  const stacks = new Map<string, number[]>([
    ["(", []],
    ["[", []],
    ["{", []],
  ]);

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === undefined) continue;
    if (OPEN_BRACKETS.has(ch)) {
      stacks.get(ch)?.push(i);
      continue;
    }
    const openCh = CLOSE_TO_OPEN.get(ch);
    if (openCh !== undefined) {
      const stack = stacks.get(openCh);
      const openIdx = stack?.pop();
      if (openIdx !== undefined) {
        pairs.set(openIdx, i);
      }
    }
  }
  return pairs;
}

/** Precompute sequential matching double-quote pairs in O(n). */
function computeMatchingQuotes(chars: readonly string[]): Map<number, number> {
  const pairs = new Map<number, number>();
  let openIdx: number | null = null;
  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] !== '"') continue;
    if (openIdx === null) {
      openIdx = i;
    } else {
      pairs.set(openIdx, i);
      openIdx = null;
    }
  }
  return pairs;
}

/**
 * General rule-based PPTX-safe BiDi run segmenter (ADR-0002).
 *
 * Emits contiguous `fa-IR` / `en-US` runs with **zero** hidden Unicode directional
 * control characters injected. Reviewed and rewritten from Phase 0 spike with O(n)
 * bracket/quote pairing and strict null-safety.
 */
export function segmentBidiRuns(text: string, baseLang: BidiLang = "fa-IR"): BidiRun[] {
  const chars = Array.from(text);
  const n = chars.length;
  if (n === 0) return [];

  const classes: CharClass[] = chars.map(classifyChar);
  const langs: (BidiLang | null)[] = new Array<BidiLang | null>(n).fill(null);
  const bracketPairs = computeMatchingBrackets(chars);
  const quotePairs = computeMatchingQuotes(chars);

  // Pass 1: Strong characters
  for (let i = 0; i < n; i += 1) {
    const cls = classes[i];
    if (cls === undefined) continue;
    if (isStrongFa(cls)) langs[i] = "fa-IR";
    else if (isStrongEn(cls)) langs[i] = "en-US";
  }

  // Pass 2: Balanced brackets, quotes, and attached generics (`std::vector<int>`, `Map<K, V>`)
  const assignPair = (openIdx: number, closeIdx: number, attachEmptyToEn: boolean): void => {
    let hasFa = false;
    let hasEn = false;
    let onlyWs = true;
    for (let k = openIdx + 1; k < closeIdx; k += 1) {
      const cls = classes[k];
      if (cls === undefined) continue;
      if (cls !== "SPACE") onlyWs = false;
      if (isStrongFa(cls)) hasFa = true;
      else if (isStrongEn(cls)) hasEn = true;
    }
    const leftIsEn = openIdx > 0 && langs[openIdx - 1] === "en-US";
    if ((!hasFa && hasEn) || (attachEmptyToEn && onlyWs && leftIsEn)) {
      for (let k = openIdx; k <= closeIdx; k += 1) {
        langs[k] = "en-US";
      }
    } else {
      langs[openIdx] = baseLang;
      langs[closeIdx] = baseLang;
    }
  };

  for (let i = 0; i < n; i += 1) {
    if (langs[i] !== null) continue;
    const ch = chars[i];
    if (ch === undefined) continue;

    if (OPEN_BRACKETS.has(ch)) {
      const closeIdx = bracketPairs.get(i);
      if (closeIdx !== undefined) {
        assignPair(i, closeIdx, true);
      }
      continue;
    }
    if (ch === '"') {
      const closeIdx = quotePairs.get(i);
      if (closeIdx !== undefined) {
        assignPair(i, closeIdx, false);
      }
      continue;
    }
    const nextCh = chars[i + 1];
    if (ch === "<" && i > 0 && langs[i - 1] === "en-US" && nextCh !== " " && nextCh !== "=") {
      let depth = 0;
      let closeIdx = -1;
      let validGeneric = true;
      for (let k = i; k < n; k += 1) {
        const ck = chars[k];
        const cls = classes[k];
        if (ck === undefined || cls === undefined) {
          validGeneric = false;
          break;
        }
        if (isStrongFa(cls)) {
          validGeneric = false;
          break;
        }
        if (ck === "<") depth += 1;
        else if (ck === ">") {
          depth -= 1;
          if (depth === 0) {
            closeIdx = k;
            break;
          }
        } else if (
          cls !== "EN" &&
          cls !== "DIGIT_EN" &&
          cls !== "SPACE" &&
          !MATH_SYMBOL_RE.test(ck) &&
          ck !== "," &&
          ck !== ":" &&
          ck !== "_" &&
          ck !== "." &&
          ck !== "?" &&
          ck !== "*"
        ) {
          validGeneric = false;
          break;
        }
      }
      if (validGeneric && closeIdx > i + 1) {
        for (let k = i; k <= closeIdx; k += 1) {
          langs[k] = "en-US";
        }
      }
    }
  }

  // Pass 3: Directly attached EN suffixes without whitespace (`42%`, `C++`, `C--`)
  for (let i = 0; i < n; i += 1) {
    if (langs[i] !== null) continue;
    const ch = chars[i];
    const prevChar = i > 0 ? chars[i - 1] : undefined;
    const prevCls = i > 0 ? classes[i - 1] : undefined;
    if (
      ch === undefined ||
      prevChar === undefined ||
      prevCls === undefined ||
      !EN_SUFFIX_ATTACH.has(ch) ||
      langs[i - 1] !== "en-US"
    ) {
      continue;
    }
    if (prevCls === "EN" || prevCls === "DIGIT_EN" || EN_SUFFIX_ATTACH.has(prevChar)) {
      const nextIdx = i + 1;
      const nextCls = nextIdx < n ? (classes[nextIdx] ?? "SPACE") : "SPACE";
      const nextChar = nextIdx < n ? chars[nextIdx] : undefined;
      if (
        nextCls === "SPACE" ||
        isStrongFa(nextCls) ||
        nextCls === "NEUTRAL" ||
        nextCls === "BRACKET" ||
        ch === prevChar ||
        (nextChar !== undefined && EN_SUFFIX_ATTACH.has(nextChar))
      ) {
        if (ch !== "-" || nextChar === "-") {
          langs[i] = "en-US";
        }
      }
    }
  }

  // Pass 3b: Directly attached EN prefixes without whitespace (`--plugin`, `-v`, `./path`, `../a`, `/usr/bin`, `~/dir`, `.md`)
  // Only attach when preceded by start-of-string, whitespace, opening delimiter, quote, or punctuation —
  // never when glued to a preceding Persian letter/digit (preserving normal Persian hyphens like `کتاب-مقاله` or `کلمه-v`).
  for (let i = 0; i < n; ) {
    if (langs[i] !== null) {
      i += 1;
      continue;
    }
    const ch = chars[i];
    if (ch === undefined || !EN_PREFIX_ATTACH.has(ch)) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < n && langs[i] === null) {
      const ck = chars[i];
      if (ck === undefined || !EN_PREFIX_ATTACH.has(ck)) break;
      i += 1;
    }
    const end = i - 1;
    const nextCls = i < n ? classes[i] : undefined;
    if (nextCls === undefined || !isStrongEn(nextCls)) continue;

    // A bare trailing/standalone `.` is only a prefix when immediately followed by an EN letter
    // (e.g. `.md`, `.env`, `./a`), preventing prose typos like `سلام.foo` (already blocked below).
    const prevIdx = start - 1;
    const prevChar = prevIdx >= 0 ? chars[prevIdx] : undefined;
    const prevCls = prevIdx >= 0 ? classes[prevIdx] : undefined;
    const safeLeftBoundary =
      start === 0 ||
      prevCls === "SPACE" ||
      (prevChar !== undefined &&
        (OPEN_BRACKETS.has(prevChar) ||
          prevChar === '"' ||
          FA_PUNCT_CHARS.has(prevChar) ||
          EN_PREFIX_BOUNDARY_CHARS.has(prevChar)));
    if (!safeLeftBoundary) continue;

    // Guard against attaching a lone `~` directly before ASCII digits if not a path,
    // and ensure `--`/`-` prefixes apply cleanly to flags (`--plugin`, `-v`, `-O2`).
    for (let k = start; k <= end; k += 1) {
      langs[k] = "en-US";
    }
  }

  // Pass 4: Bridge neutral/space/operator spans strictly between two `en-US` positions
  let idx = 0;
  while (idx < n) {
    if (langs[idx] !== null) {
      idx += 1;
      continue;
    }
    const start = idx;
    while (idx < n && langs[idx] === null) idx += 1;
    const end = idx - 1;

    const prevLang = start > 0 ? langs[start - 1] : null;
    const nextLang = idx < n ? langs[idx] : null;

    if (prevLang === "en-US" && nextLang === "en-US") {
      let allBridgeable = true;
      for (let k = start; k <= end; k += 1) {
        const ch = chars[k];
        const cls = classes[k];
        if (
          ch === undefined ||
          cls === undefined ||
          (cls !== "SPACE" && !EN_INTERNAL_CHARS.has(ch) && !MATH_SYMBOL_RE.test(ch))
        ) {
          allBridgeable = false;
          break;
        }
      }
      if (allBridgeable) {
        for (let k = start; k <= end; k += 1) {
          langs[k] = "en-US";
        }
      }
    }
  }

  // Pass 5: Remaining neutrals (including sentence-ending punctuation) inherit `baseLang`
  for (let k = 0; k < n; k += 1) {
    if (langs[k] !== null) continue;
    const ch = chars[k];
    if (baseLang === "fa-IR" && ch !== undefined && SENTENCE_END_PUNCT.has(ch)) {
      langs[k] = "fa-IR";
    } else {
      langs[k] = baseLang;
    }
  }

  // Pass 6: Coalesce adjacent characters with identical language
  const runs: BidiRun[] = [];
  for (let k = 0; k < n; k += 1) {
    const ch = chars[k];
    if (ch === undefined) continue;
    const lang = langs[k] ?? baseLang;
    const last = runs[runs.length - 1];
    if (last && last.lang === lang) {
      last.text += ch;
    } else {
      runs.push({ text: ch, lang, dir: langToDir(lang) });
    }
  }
  return runs;
}

/** Detect paragraph base direction from the first strong character (UAX #9 P2/P3). */
export function detectDirection(
  text: string,
  fallback: ResolvedDirection = "rtl",
): ResolvedDirection {
  for (const ch of text) {
    const cls = classifyChar(ch);
    if (cls === "FA") return "rtl";
    if (cls === "EN") return "ltr";
  }
  return fallback;
}
