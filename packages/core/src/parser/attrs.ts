import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import {
  type AnimationDirection,
  type AnimationEffect,
  type AnimationTrigger,
  type Direction,
  type ElementAnimationSpec,
  type SlideLayoutType,
  SlideLayoutTypeSchema,
  type SlideTransition,
} from "../ir.ts";
import { parseTransitionString } from "./frontmatter.ts";

export interface ParsedAttrs {
  readonly classes: string[];
  readonly flags: string[];
  readonly entries: Record<string, string>;
  readonly animation?: ElementAnimationSpec;
  readonly transition?: SlideTransition;
  readonly dir?: Direction;
  readonly layout?: SlideLayoutType;
  readonly highlightLines?: number[];
}

export interface StripAttrsResult {
  readonly text: string;
  readonly rawAttrs: string | null;
  readonly startColumnOffset: number;
}

const DEFAULT_ANIM_DURATION_MS = 400;

/**
 * Strip a trailing `{...}` attribute block from a line, ignoring inline code spans
 * and unmatched braces.
 */
export function stripTrailingAttrs(input: string): StripAttrsResult {
  const trimmedEnd = input.trimEnd();
  if (!trimmedEnd.endsWith("}")) {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
  }

  // Scan forward to track inline code spans (`...`) and find top-level `{` candidates.
  let inCodeTicks = 0;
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
    if (ch === "`") {
      let count = 1;
      while (trimmedEnd[i + count] === "`") {
        count += 1;
      }
      inCodeTicks = count;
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
    if (ch === "{") {
      lastOpenIndex = i;
    } else if (ch === "}") {
      lastOpenIndex = -1;
    }
  }

  if (lastOpenIndex === -1 || inCodeTicks > 0 || inQuote !== null) {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
  }

  const rawAttrs = trimmedEnd.slice(lastOpenIndex + 1, -1).trim();
  // Require a space before `{` unless the entire trimmed line is an attribute block.
  const before = trimmedEnd.slice(0, lastOpenIndex);
  if (before.length > 0 && !/\s$/.test(before)) {
    return { text: input, rawAttrs: null, startColumnOffset: 0 };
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

function mapAnimationPreset(
  value: string,
): { effect: AnimationEffect; direction?: AnimationDirection } | null {
  const normalized = value.trim().toLowerCase();
  switch (normalized) {
    case "appear":
      return { effect: "appear" };
    case "fade":
      return { effect: "fade" };
    case "fade-up":
      return { effect: "fade", direction: "bottom" };
    case "fade-down":
      return { effect: "fade", direction: "top" };
    case "fade-left":
      return { effect: "fade", direction: "right" };
    case "fade-right":
      return { effect: "fade", direction: "left" };
    case "fly":
    case "fly-up":
      return { effect: "fly", direction: "bottom" };
    case "fly-down":
      return { effect: "fly", direction: "top" };
    case "fly-left":
      return { effect: "fly", direction: "right" };
    case "fly-right":
      return { effect: "fly", direction: "left" };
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

    // Read key/token until whitespace or '='.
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
          "Use one of: title, content, two-column, image, table, code, blank.",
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
          "Use one of: none, fade, push, wipe, split, cut (optionally with -left/-right/-up/-down).",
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
      if (parsedDurationMs !== undefined) {
        durationMs = parsedDurationMs;
      }

      animation = {
        effect: preset.effect,
        trigger,
        delayMs,
        durationMs,
      };
      if (preset.direction !== undefined) {
        animation.direction = preset.direction;
      }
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
  };

  return { attrs, diagnostics };
}
