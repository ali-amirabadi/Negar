export type RunLang = "fa-IR" | "en-US";

export interface LangRun {
  text: string;
  lang: RunLang;
}

type CharClass = "FA" | "EN" | "DIGIT_FA" | "DIGIT_EN" | "SPACE" | "BRACKET" | "QUOTE" | "NEUTRAL";

const FA_LETTER_RE = /[\u0600-\u065F\u066E-\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u200C\u200D]/;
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

// Characters that attach strictly to an adjacent EN/DIGIT_EN token (no whitespace).
const EN_SUFFIX_ATTACH = new Set(["%", "°", "+", "-"]);
// Operators/path chars that bridge two EN/DIGIT_EN expressions or stay inside code/URLs.
const EN_INTERNAL_CHARS = new Set(["_", ":", "/", "\\", ".", ",", "-", "+", "=", "*", "&", "|", "^", "~", "$", "#", "@", "?", "!", "<", ">", "'", "%"]);
// Sentence-ending punctuation that returns to Persian base direction when ending a clause.
const SENTENCE_END_PUNCT = new Set([".", "!", "?", ";", ":"]);

function isMathSymbol(ch: string): boolean {
  return MATH_SYMBOL_RE.test(ch);
}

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

function findMatchingBracket(chars: string[], openIdx: number): number {
  const openCh = chars[openIdx] ?? "";
  const closeCh = OPEN_BRACKETS.get(openCh);
  if (!closeCh) return -1;
  let depth = 0;
  for (let i = openIdx; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingQuote(chars: string[], openIdx: number): number {
  for (let i = openIdx + 1; i < chars.length; i++) {
    if (chars[i] === '"') return i;
  }
  return -1;
}

/**
 * General rule-based run segmenter derived from Windows PowerPoint's native OOXML output.
 *
 * Emits contiguous `fa-IR` / `en-US` runs with NO hidden Unicode directional control chars.
 * Rules:
 * 1. Persian letters, ZWNJ/ZWJ, Persian digits, and Persian punctuation -> `fa-IR`.
 * 2. Latin letters and ASCII digits -> `en-US`.
 * 3. Balanced brackets `() [] {}`: if interior contains NO `FA`/`DIGIT_FA` and at least one
 *    `EN`/`DIGIT_EN`, the entire span including both brackets -> `en-US`; otherwise the outer
 *    brackets stay `fa-IR` and the interior is resolved normally.
 * 4. Balanced double quotes `"..."`: same rule as brackets.
 * 5. Neutral/operator/path chars and spaces strictly between two `en-US` positions -> `en-US`.
 * 6. Directly attached suffixes (`%`, `°`, `++`, `--`) right after `en-US` -> `en-US`.
 * 7. Remaining neutrals and boundary spaces take `baseLang` (`fa-IR` for RTL prose).
 */
export function segmentBidiRuns(text: string, baseLang: RunLang = "fa-IR"): LangRun[] {
  const chars = Array.from(text);
  const n = chars.length;
  if (n === 0) return [];

  const classes: CharClass[] = chars.map(classifyChar);
  const langs: (RunLang | null)[] = new Array<RunLang | null>(n).fill(null);

  // Pass 1: Strong characters
  for (let i = 0; i < n; i++) {
    const cls = classes[i]!;
    if (isStrongFa(cls)) langs[i] = "fa-IR";
    else if (isStrongEn(cls)) langs[i] = "en-US";
  }

  // Pass 2: Balanced brackets (including empty `()`/`[]`/`{}` attached to EN), generic `<...>`, and double quotes
  const assignPair = (openIdx: number, closeIdx: number, attachEmptyToEn: boolean) => {
    let hasFa = false;
    let hasEn = false;
    let onlyWs = true;
    for (let k = openIdx + 1; k < closeIdx; k++) {
      const c = classes[k]!;
      if (c !== "SPACE") onlyWs = false;
      if (isStrongFa(c)) hasFa = true;
      else if (isStrongEn(c)) hasEn = true;
    }
    const leftIsEn = openIdx > 0 && langs[openIdx - 1] === "en-US";
    if ((!hasFa && hasEn) || (attachEmptyToEn && onlyWs && leftIsEn)) {
      for (let k = openIdx; k <= closeIdx; k++) {
        langs[k] = "en-US";
      }
    } else {
      langs[openIdx] = baseLang;
      langs[closeIdx] = baseLang;
    }
  };

  for (let i = 0; i < n; i++) {
    if (langs[i] !== null) continue;
    const ch = chars[i]!;
    if (OPEN_BRACKETS.has(ch)) {
      const closeIdx = findMatchingBracket(chars, i);
      if (closeIdx !== -1) assignPair(i, closeIdx, true);
    } else if (ch === '"') {
      const closeIdx = findMatchingQuote(chars, i);
      if (closeIdx !== -1) assignPair(i, closeIdx, false);
    } else if (ch === "<" && i > 0 && langs[i - 1] === "en-US" && chars[i + 1] !== " " && chars[i + 1] !== "=") {
      // Balanced generic/template angle brackets attached to an EN identifier (e.g. std::vector<int>, Map<K, V>)
      let depth = 0;
      let closeIdx = -1;
      let validGeneric = true;
      for (let k = i; k < n; k++) {
        const ck = chars[k]!;
        const cls = classes[k]!;
        if (isStrongFa(cls)) {
          validGeneric = false;
          break;
        }
        if (ck === "<") depth++;
        else if (ck === ">") {
          depth--;
          if (depth === 0) {
            closeIdx = k;
            break;
          }
        } else if (cls !== "EN" && cls !== "DIGIT_EN" && cls !== "SPACE" && !isMathSymbol(ck) && ck !== "," && ck !== ":" && ck !== "_" && ck !== "." && ck !== "?" && ck !== "*") {
          validGeneric = false;
          break;
        }
      }
      if (validGeneric && closeIdx > i + 1) {
        for (let k = i; k <= closeIdx; k++) {
          langs[k] = "en-US";
        }
      }
    }
  }

  // Pass 3: Directly attached EN suffixes without whitespace (e.g., 42%, 10.5%, C++)
  for (let i = 0; i < n; i++) {
    if (langs[i] !== null) continue;
    const ch = chars[i]!;
    if (EN_SUFFIX_ATTACH.has(ch) && i > 0 && langs[i - 1] === "en-US") {
      // Allow repeating suffix like C++, C--, 100%%, or trailing single suffix before space/FA/end
      const prevChar = chars[i - 1]!;
      if (classes[i - 1] === "EN" || classes[i - 1] === "DIGIT_EN" || EN_SUFFIX_ATTACH.has(prevChar)) {
        const nextIdx = i + 1;
        const nextCls = nextIdx < n ? classes[nextIdx]! : "SPACE";
        if (nextCls === "SPACE" || isStrongFa(nextCls) || nextCls === "NEUTRAL" || nextCls === "BRACKET" || ch === prevChar || (nextIdx < n && EN_SUFFIX_ATTACH.has(chars[nextIdx]!))) {
          // Do not attach a binary '-' when followed by another EN without operator context unless bridged in Pass 4
          if (ch !== "-" || (i + 1 < n && chars[i + 1] === "-")) {
            langs[i] = "en-US";
          }
        }
      }
    }
  }

  // Pass 4: Bridge neutral/space/operator spans strictly between two `en-US` positions
  // (handles `O(n log n)`, `Merge Sort`, `a[i] <= b[j]`, `src/core/parser.ts`, `C:\Users\Ali\talk.md`, URLs, ISO dates, CLI commands).
  let i = 0;
  while (i < n) {
    if (langs[i] !== null) {
      i++;
      continue;
    }
    const start = i;
    while (i < n && langs[i] === null) i++;
    const end = i - 1;

    const prevLang = start > 0 ? langs[start - 1] : null;
    const nextLang = i < n ? langs[i] : null;

    if (prevLang === "en-US" && nextLang === "en-US") {
      let allBridgeable = true;
      for (let k = start; k <= end; k++) {
        const ch = chars[k]!;
        const cls = classes[k]!;
        if (cls !== "SPACE" && !EN_INTERNAL_CHARS.has(ch) && !isMathSymbol(ch)) {
          allBridgeable = false;
          break;
        }
      }
      if (allBridgeable) {
        for (let k = start; k <= end; k++) {
          langs[k] = "en-US";
        }
      }
    }
  }

  // Pass 5: Leading EN-attached URL/path symbols? (already handled inside Pass 4 except trailing single char)
  // Keep sentence-ending punctuation (`.`, `!`, `?`, `;`, `:`) in `baseLang` when ending an EN span before FA/end.
  for (let k = 0; k < n; k++) {
    if (langs[k] !== null) continue;
    const ch = chars[k]!;
    if (baseLang === "fa-IR" && SENTENCE_END_PUNCT.has(ch)) {
      langs[k] = "fa-IR";
    } else {
      langs[k] = baseLang;
    }
  }

  // Pass 6: Coalesce adjacent characters with identical language
  const runs: LangRun[] = [];
  for (let k = 0; k < n; k++) {
    const ch = chars[k]!;
    const lang = langs[k] ?? baseLang;
    const last = runs[runs.length - 1];
    if (last && last.lang === lang) {
      last.text += ch;
    } else {
      runs.push({ text: ch, lang });
    }
  }
  return runs;
}
