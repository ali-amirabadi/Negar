import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import {
  type AnimationEffect,
  type AnimationOrigin,
  type AnimationTrigger,
  type Direction,
  type ElementAnimationSpec,
  type SlideChrome,
  type SlideLayoutType,
  SlideLayoutTypeSchema,
  type SlideTransition,
} from "../ir.ts";
import { parseTransitionString } from "./frontmatter.ts";

export interface ParsedCodeCallout {
  readonly line: number;
  readonly text: string;
}

export interface ParsedCodeLineRange {
  readonly start: number;
  readonly end: number;
}

export interface ParsedAttrs {
  readonly classes: string[];
  readonly flags: string[];
  readonly entries: Record<string, string>;
  readonly animation?: ElementAnimationSpec;
  readonly transition?: SlideTransition;
  readonly dir?: Direction;
  readonly layout?: SlideLayoutType;
  readonly highlightLines?: number[];
  readonly steps?: number[][];
  readonly callouts?: ParsedCodeCallout[];
  readonly src?: string;
  readonly lines?: ParsedCodeLineRange;
  readonly morphId?: string;
  readonly chromeOverride?: Partial<SlideChrome>;
}

export interface StripAttrsResult {
  readonly text: string;
  readonly rawAttrs: string | null;
  readonly startColumnOffset: number;
  readonly warningSuggestion?: string;
}

const DEFAULT_ANIM_DURATION_MS = 400;

export const KNOWN_ATTR_KEYS = new Set([
  "anim",
  "after",
  "delay",
  "duration",
  "dir",
  "layout",
  "transition",
  "highlight",
  "steps",
  "callout",
  "src",
  "lines",
  "morph",
  "chrome",
  "header",
  "footer",
  "logo",
  "progress",
]);

export const KNOWN_ATTR_FLAGS = new Set(["click", "with", "no-chrome"]);
const KNOWN_CLASS_TOKEN_RE = /^\.[A-Za-z][A-Za-z0-9_-]*$/;

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) {
    return 3;
  }
  const prev = Array.from({ length: n + 1 }, (_, idx) => idx);
  for (let i = 1; i <= m; i += 1) {
    let diag = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = prev[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(temp + 1, (prev[j - 1] ?? 0) + 1, diag + cost);
      diag = temp;
    }
  }
  return prev[n] ?? 3;
}

function findClosestKeyword(token: string, candidates: ReadonlySet<string>): string | null {
  const lower = token.toLowerCase();
  if (lower.length < 3) {
    return null;
  }
  let best: string | null = null;
  let bestDist = 3;
  for (const candidate of candidates) {
    const dist = levenshtein(lower, candidate);
    const maxAllowed = lower.length <= 3 ? 1 : 2;
    if (dist > 0 && dist <= maxAllowed && dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

function tokenizeAttrCandidate(rawAttrs: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const len = rawAttrs.length;
  while (i < len) {
    while (i < len && /\s/.test(rawAttrs[i] ?? "")) {
      i += 1;
    }
    if (i >= len) {
      break;
    }
    let current = "";
    let inQuote: '"' | "'" | null = null;
    let escaped = false;
    while (i < len) {
      const ch = rawAttrs[i] ?? "";
      if (escaped) {
        current += ch;
        escaped = false;
        i += 1;
        continue;
      }
      if (inQuote) {
        current += ch;
        if (ch === "\\") {
          escaped = true;
        } else if (ch === inQuote) {
          inQuote = null;
        }
        i += 1;
        continue;
      }
      if (/\s/.test(ch)) {
        break;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
      }
      current += ch;
      i += 1;
    }
    if (current.length > 0) {
      tokens.push(current);
    }
  }
  return tokens;
}

function classifyCandidate(
  rawAttrs: string,
): { kind: "attrs" } | { kind: "typo"; suggestion: string } | { kind: "literal" } {
  if (rawAttrs.length === 0) {
    return { kind: "literal" };
  }
  const tokens = tokenizeAttrCandidate(rawAttrs);
  if (tokens.length === 0) {
    return { kind: "literal" };
  }

  let hasKnownAttr = false;
  const typoSuggestions: string[] = [];

  for (const token of tokens) {
    const eqIdx = token.indexOf("=");
    if (eqIdx > 0) {
      const key = token.slice(0, eqIdx);
      if (KNOWN_ATTR_KEYS.has(key)) {
        hasKnownAttr = true;
      } else {
        const closest = findClosestKeyword(key, KNOWN_ATTR_KEYS);
        if (closest) {
          typoSuggestions.push(`'${key}' -> '${closest}'`);
        }
      }
      continue;
    }
    if (KNOWN_CLASS_TOKEN_RE.test(token) || KNOWN_ATTR_FLAGS.has(token)) {
      hasKnownAttr = true;
      continue;
    }
    const closestFlag = findClosestKeyword(token, KNOWN_ATTR_FLAGS);
    if (closestFlag) {
      typoSuggestions.push(`'${token}' -> '${closestFlag}'`);
    }
  }

  if (typoSuggestions.length > 0) {
    return {
      kind: "typo",
      suggestion: `Did you mean ${typoSuggestions.join(", ")}?`,
    };
  }
  if (hasKnownAttr) {
    return { kind: "attrs" };
  }
  return { kind: "literal" };
}

/**
 * Strip a trailing `{...}` attribute block from a line only when it contains valid
 * Negar attributes (`.class`, known keys/flags). Ignores inline code spans, math
 * formulas (`$...$` / `$$...$$`), and literal braces like `{1, 2, 3}`.
 * Returns `warningSuggestion` when braces look like misspelled attributes.
 */
export function stripTrailingAttrs(input: string): StripAttrsResult {
  const trimmedEnd = input.trimEnd();
  if (!trimmedEnd.endsWith("}")) {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
  }

  let inCodeTicks = 0;
  let inMathDollars = 0;
  let inQuote: '"' | "'" | null = null;
  let lastOpenIndex = -1;
  let escaped = false;

  for (let i = 0; i < trimmedEnd.length - 1; i += 1) {
    const ch = trimmedEnd[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inCodeTicks > 0) {
      if (ch === "`") {
        let count = 1;
        while (trimmedEnd[i + count] === "`") {
          count += 1;
        }
        if (count === inCodeTicks) {
          inCodeTicks = 0;
        }
        i += count - 1;
      }
      continue;
    }
    if (inMathDollars > 0) {
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === "$") {
        let count = 1;
        while (trimmedEnd[i + count] === "$") {
          count += 1;
        }
        if (count === inMathDollars) {
          inMathDollars = 0;
        }
        i += count - 1;
      }
      continue;
    }
    if (ch === "`") {
      let count = 1;
      while (trimmedEnd[i + count] === "`") {
        count += 1;
      }
      inCodeTicks = count;
      i += count - 1;
      continue;
    }
    if (ch === "$") {
      let count = 1;
      while (trimmedEnd[i + count] === "$") {
        count += 1;
      }
      inMathDollars = count;
      i += count - 1;
      continue;
    }
    if (inQuote) {
      if (ch === "\\") {
        escaped = true;
      } else if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === "{") {
      lastOpenIndex = i;
    } else if (ch === "}") {
      lastOpenIndex = -1;
    }
  }

  if (lastOpenIndex === -1 || inCodeTicks > 0 || inMathDollars > 0 || inQuote !== null) {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
  }

  const before = trimmedEnd.slice(0, lastOpenIndex);
  if (before.length > 0 && !/\s$/.test(before)) {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
  }

  const rawAttrs = trimmedEnd.slice(lastOpenIndex + 1, -1).trim();
  const classification = classifyCandidate(rawAttrs);
  if (classification.kind === "literal") {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
  }
  if (classification.kind === "typo") {
    return {
      text: input,
      rawAttrs: null,
      startColumnOffset: lastOpenIndex,
      warningSuggestion: classification.suggestion,
    };
  }

  return {
    text: before.trimEnd(),
    rawAttrs,
    startColumnOffset: lastOpenIndex,
  };
}

function parseDurationMs(raw: string): number | null {
  const match = /^(\d+(?:\.\d+)?)(ms|s)?$/i.exec(raw.trim());
  if (!match) {
    return null;
  }
  const num = Number(match[1]);
  const unit = (match[2] ?? "s").toLowerCase();
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return Math.round(unit === "ms" ? num : num * 1000);
}

function parseLineRanges(raw: string): number[] | null {
  const result = new Set<number>();
  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (parts.length === 0) {
    return null;
  }
  for (const part of parts) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (start < 1 || end < start || end - start > 500) {
        return null;
      }
      for (let n = start; n <= end; n += 1) {
        result.add(n);
      }
      continue;
    }
    if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n < 1) {
        return null;
      }
      result.add(n);
      continue;
    }
    return null;
  }
  return [...result].sort((a, b) => a - b);
}

/**
 * Motion-based preset mapping: suffix names the motion direction,
 * and `from` stores the origin edge from which the element enters.
 */
function mapAnimationPreset(
  value: string,
): { effect: AnimationEffect; from?: AnimationOrigin } | null {
  const normalized = value.trim().toLowerCase();
  switch (normalized) {
    case "appear":
      return { effect: "appear" };
    case "fade":
      return { effect: "fade" };
    case "fade-up":
      return { effect: "fade", from: "bottom" };
    case "fade-down":
      return { effect: "fade", from: "top" };
    case "fade-left":
      return { effect: "fade", from: "right" };
    case "fade-right":
      return { effect: "fade", from: "left" };
    case "fly":
    case "fly-up":
      return { effect: "fly", from: "bottom" };
    case "fly-down":
      return { effect: "fly", from: "top" };
    case "fly-left":
      return { effect: "fly", from: "right" };
    case "fly-right":
      return { effect: "fly", from: "left" };
    default:
      return null;
  }
}

export function parseAttrs(
  rawAttrs: string,
  location: SourceLocation,
): { attrs: ParsedAttrs; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const classes: string[] = [];
  const flags: string[] = [];
  const entries: Record<string, string> = {};

  let i = 0;
  const len = rawAttrs.length;

  while (i < len) {
    while (i < len && /\s/.test(rawAttrs[i] ?? "")) {
      i += 1;
    }
    if (i >= len) {
      break;
    }

    let token = "";
    while (i < len && !/[\s=]/.test(rawAttrs[i] ?? "")) {
      token += rawAttrs[i];
      i += 1;
    }

    if (token.length === 0) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Unexpected character '${rawAttrs[i] ?? ""}' in attribute block '{${rawAttrs}}'.`,
          location,
          "Use space-separated tokens like `{.title-slide dir=ltr anim=fade-up click}`.",
        ),
      );
      i += 1;
      continue;
    }

    if (rawAttrs[i] === "=") {
      i += 1;
      let value = "";
      const quote = rawAttrs[i];
      if (quote === '"' || quote === "'") {
        i += 1;
        let closed = false;
        while (i < len) {
          const ch = rawAttrs[i];
          if (ch === "\\" && i + 1 < len) {
            value += rawAttrs[i + 1];
            i += 2;
            continue;
          }
          if (ch === quote) {
            i += 1;
            closed = true;
            break;
          }
          value += ch;
          i += 1;
        }
        if (!closed) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PARSE-005",
              "error",
              `Unclosed quote for attribute '${token}' in '{${rawAttrs}}'.`,
              location,
              `Add a closing ${quote} after the value of '${token}'.`,
            ),
          );
        }
      } else {
        while (i < len && !/\s/.test(rawAttrs[i] ?? "")) {
          value += rawAttrs[i];
          i += 1;
        }
        if (value.length === 0) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PARSE-005",
              "error",
              `Attribute '${token}' is missing a value.`,
              location,
              `Provide a value after '${token}=', e.g. '${token}=fade'.`,
            ),
          );
          continue;
        }
      }
      entries[token] = value;
    } else if (token.startsWith(".")) {
      const className = token.slice(1);
      if (className.length > 0) {
        classes.push(className);
      }
    } else {
      flags.push(token);
    }
  }

  let dir: Direction | undefined;
  const rawDir = entries["dir"];
  if (rawDir !== undefined) {
    if (rawDir === "rtl" || rawDir === "ltr" || rawDir === "auto") {
      dir = rawDir;
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid dir attribute '${rawDir}'.`,
          location,
          "Use dir=rtl, dir=ltr, or dir=auto.",
        ),
      );
    }
  }

  let layout: SlideLayoutType | undefined;
  if (classes.includes("title-slide")) {
    layout = "title";
  }
  const rawLayout = entries["layout"];
  if (rawLayout !== undefined) {
    const parsedLayout = SlideLayoutTypeSchema.safeParse(rawLayout);
    if (!parsedLayout.success) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid layout attribute '${rawLayout}'.`,
          location,
          "Use one of: title, content, two-column, image, table, code, comparison, full-bleed, quote, timeline, toc, quiz, blank.",
        ),
      );
    } else {
      layout = parsedLayout.data;
    }
  }

  let transition: SlideTransition | undefined;
  const rawTransition = entries["transition"];
  if (rawTransition !== undefined) {
    const parsedTransition = parseTransitionString(rawTransition);
    if (!parsedTransition) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Unknown transition attribute '${rawTransition}'.`,
          location,
          "Use one of: none, fade, push, wipe, split, cut, morph (optionally with -left/-right/-up/-down).",
        ),
      );
    } else {
      transition = parsedTransition;
    }
  }

  let highlightLines: number[] | undefined;
  const rawHighlight = entries["highlight"];
  if (rawHighlight !== undefined) {
    const parsedRanges = parseLineRanges(rawHighlight);
    if (!parsedRanges) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid highlight line range '${rawHighlight}'.`,
          location,
          'Use comma-separated positive line numbers or ranges, e.g. highlight="1,3-4".',
        ),
      );
    } else {
      highlightLines = parsedRanges;
    }
  }

  let steps: number[][] | undefined;
  const rawSteps = entries["steps"];
  if (rawSteps !== undefined) {
    const parts = rawSteps.split("|");
    const parsedSteps: number[][] = [];
    let valid = parts.length > 0;
    for (const part of parts) {
      const trimmed = part.trim();
      const range = trimmed.length > 0 ? parseLineRanges(trimmed) : null;
      if (!range || range.length === 0) {
        valid = false;
        break;
      }
      parsedSteps.push(range);
    }
    if (!valid) {
      diagnostics.push(
        createDiagnostic(
          "NEG-CODE-001",
          "error",
          `Invalid code steps specification '${rawSteps}'.`,
          location,
          'Use pipe-separated positive line ranges, e.g. steps="1|2-3|4".',
        ),
      );
    } else {
      steps = parsedSteps;
    }
  }

  let callouts: ParsedCodeCallout[] | undefined;
  const rawCallout = entries["callout"];
  if (rawCallout !== undefined) {
    const parts = rawCallout.split("|");
    const parsedCallouts: ParsedCodeCallout[] = [];
    let valid = parts.length > 0;
    for (const part of parts) {
      const trimmed = part.trim();
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx <= 0) {
        valid = false;
        break;
      }
      const lineStr = trimmed.slice(0, colonIdx).trim();
      const text = trimmed.slice(colonIdx + 1).trim();
      if (!/^[1-9]\d*$/.test(lineStr) || text.length === 0) {
        valid = false;
        break;
      }
      parsedCallouts.push({ line: Number.parseInt(lineStr, 10), text });
    }
    if (!valid) {
      diagnostics.push(
        createDiagnostic(
          "NEG-CODE-001",
          "error",
          `Invalid code callout specification '${rawCallout}'.`,
          location,
          'Use pipe-separated "line: text" entries, e.g. callout="1: توضیح|4: جمع‌بندی".',
        ),
      );
    } else {
      callouts = parsedCallouts;
    }
  }

  let src: string | undefined;
  const rawSrc = entries["src"];
  if (rawSrc !== undefined) {
    if (rawSrc.trim().length === 0) {
      diagnostics.push(
        createDiagnostic(
          "NEG-CODE-001",
          "error",
          "Code block attribute 'src' cannot be empty.",
          location,
          'Provide a relative path inside the deck root, e.g. src="./algo.cpp".',
        ),
      );
    } else {
      src = rawSrc.trim();
    }
  }

  let lines: ParsedCodeLineRange | undefined;
  const rawLines = entries["lines"];
  if (rawLines !== undefined) {
    const trimmed = rawLines.trim();
    const m = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(trimmed);
    if (!m) {
      diagnostics.push(
        createDiagnostic(
          "NEG-CODE-001",
          "error",
          `Invalid code line range '${rawLines}'.`,
          location,
          "Use a 1-based line or range such as lines=10 or lines=10-30.",
        ),
      );
    } else {
      const start = Number.parseInt(m[1] ?? "0", 10);
      const end = m[2] !== undefined ? Number.parseInt(m[2], 10) : start;
      if (end < start) {
        diagnostics.push(
          createDiagnostic(
            "NEG-CODE-001",
            "error",
            `Invalid code line range '${rawLines}': end line (${end}) is before start line (${start}).`,
            location,
            `Use ascending bounds such as lines=${end}-${start}.`,
          ),
        );
      } else {
        lines = { start, end };
      }
    }
  }

  let parsedAfterMs: number | undefined;
  const rawAfter = entries["after"];
  if (rawAfter !== undefined) {
    const parsedAfter = parseDurationMs(rawAfter);
    if (parsedAfter === null) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid after delay '${rawAfter}'.`,
          location,
          "Use a duration such as after=0.3s or after=300ms.",
        ),
      );
    } else {
      parsedAfterMs = parsedAfter;
    }
  }

  let parsedDelayMs: number | undefined;
  const rawDelay = entries["delay"];
  if (rawDelay !== undefined) {
    const parsedDelay = parseDurationMs(rawDelay);
    if (parsedDelay === null) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid animation delay '${rawDelay}'.`,
          location,
          "Use a duration such as delay=0.2s or delay=200ms.",
        ),
      );
    } else {
      parsedDelayMs = parsedDelay;
    }
  }

  let parsedDurationMs: number | undefined;
  const rawDuration = entries["duration"];
  if (rawDuration !== undefined) {
    const parsedDuration = parseDurationMs(rawDuration);
    if (parsedDuration === null) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid animation duration '${rawDuration}'.`,
          location,
          "Use a duration such as duration=0.4s or duration=400ms.",
        ),
      );
    } else {
      parsedDurationMs = parsedDuration;
    }
  }

  let animation: ElementAnimationSpec | undefined;
  const rawAnim = entries["anim"];
  if (rawAnim !== undefined) {
    const preset = mapAnimationPreset(rawAnim);
    if (!preset) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Unsupported animation preset '${rawAnim}'.`,
          location,
          "Use one of: appear, fade, fade-up, fade-down, fade-left, fade-right, fly, fly-up, fly-down, fly-left, fly-right.",
        ),
      );
    } else {
      let trigger: AnimationTrigger = "click";
      let delayMs = 0;
      let durationMs = preset.effect === "appear" ? 0 : DEFAULT_ANIM_DURATION_MS;

      if (flags.includes("with")) {
        trigger = "with";
      } else if (flags.includes("click")) {
        trigger = "click";
      }
      if (parsedAfterMs !== undefined) {
        trigger = "after";
        delayMs = parsedAfterMs;
      }
      if (parsedDelayMs !== undefined) {
        delayMs = parsedDelayMs;
      }
      if (parsedDurationMs !== undefined) {
        durationMs = parsedDurationMs;
      }

      animation = {
        effect: preset.effect,
        trigger,
        delayMs,
        durationMs,
      };
      if (preset.from !== undefined) {
        animation.from = preset.from;
      }
    }
  }

  let morphId: string | undefined;
  const rawMorph = entries["morph"];
  if (rawMorph !== undefined) {
    const trimmedMorph = rawMorph.trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(trimmedMorph)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-005",
          "error",
          `Invalid morph identifier '${rawMorph}'.`,
          location,
          "Use an ASCII identifier matching /^[A-Za-z][A-Za-z0-9_-]{0,40}$/, e.g. morph=hero.",
        ),
      );
    } else {
      morphId = trimmedMorph;
    }
  }

  let chromeOverride: Partial<SlideChrome> | undefined;
  const setChromeField = (key: keyof SlideChrome, value: boolean): void => {
    chromeOverride = { ...(chromeOverride ?? {}), [key]: value };
  };
  if (flags.includes("no-chrome")) {
    chromeOverride = { header: false, footer: false, logo: false, progress: false };
  }
  const parseBoolKey = (key: string): boolean | undefined => {
    const raw = entries[key];
    if (raw === undefined) return undefined;
    const lower = raw.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-005",
        "error",
        `Invalid boolean value '${raw}' for attribute '${key}'.`,
        location,
        `Use ${key}=true or ${key}=false.`,
      ),
    );
    return undefined;
  };
  const chromeAll = parseBoolKey("chrome");
  if (chromeAll !== undefined) {
    chromeOverride = { header: chromeAll, footer: chromeAll, logo: chromeAll, progress: chromeAll };
  }
  for (const field of ["header", "footer", "logo", "progress"] as const) {
    const val = parseBoolKey(field);
    if (val !== undefined) {
      setChromeField(field, val);
    }
  }

  const attrs: ParsedAttrs = {
    classes,
    flags,
    entries,
    ...(animation !== undefined ? { animation } : {}),
    ...(transition !== undefined ? { transition } : {}),
    ...(dir !== undefined ? { dir } : {}),
    ...(layout !== undefined ? { layout } : {}),
    ...(highlightLines !== undefined ? { highlightLines } : {}),
    ...(steps !== undefined ? { steps } : {}),
    ...(callouts !== undefined ? { callouts } : {}),
    ...(src !== undefined ? { src } : {}),
    ...(lines !== undefined ? { lines } : {}),
    ...(morphId !== undefined ? { morphId } : {}),
    ...(chromeOverride !== undefined ? { chromeOverride } : {}),
  };

  return { attrs, diagnostics };
}
