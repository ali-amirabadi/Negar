import { generate as generateQr, correction as qrCorrection } from "lean-qr";
import type {
  Code,
  Heading,
  Image,
  List,
  ListItem as MdastListItem,
  Paragraph as MdastParagraph,
  TableCell as MdastTableCell,
  PhrasingContent,
  Root,
  RootContent,
  Table,
} from "mdast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import type {
  AnimationStep,
  ChartElement,
  ChartSeries,
  ChartType,
  CodeElement,
  DeckMetadata,
  Direction,
  ElementAnimationSpec,
  HeadingElement,
  ImageElement,
  InlineStyle,
  ListElement,
  ListItem,
  MathElement,
  Paragraph,
  QrElement,
  QrErrorCorrection,
  ResolvedDirection,
  SlideChrome,
  SlideElement,
  SlideLayoutType,
  SlideTransition,
  TableCell,
  TableElement,
  TextElement,
  TextSpan,
} from "../ir.ts";
import { createPluginRegistry, executePluginDirective, type NegarPlugin } from "../plugin.ts";
import { parseAlgorithmBlock } from "./algorithm.ts";
import {
  KNOWN_ATTR_FLAGS,
  KNOWN_ATTR_KEYS,
  type ParsedAttrs,
  parseAttrs,
  stripTrailingAttrs,
} from "./attrs.ts";
import { type BibEntry, formatBibEntry, formatShortApaCitation, parseBibtex } from "./bibtex.ts";
import { parseDirectiveBlocks, splitSlides } from "./blocks.ts";
import { buildCodeLines } from "./code-lines.ts";
import { parseCsv, parseNumericCell } from "./csv.ts";
import { extractFrontmatter } from "./frontmatter.ts";
import { expandIncludes } from "./include.ts";
import { parseMemoryBlock } from "./memory.ts";
import { parseMermaidBlock } from "./mermaid.ts";
import { type IncludeResolver, sanitizeHref, validateRelativePath } from "./security.ts";
import {
  mapMdastLocation,
  normalizeNewlines,
  type SourceLine,
  toSourceLines,
} from "./source-lines.ts";

export type OutputMode = "slide" | "handout";

export interface ParseDeckOptions {
  readonly file?: string;
  readonly includeResolver?: IncludeResolver;
  readonly maxIncludeDepth?: number;
  readonly mode?: OutputMode;
  readonly plugins?: readonly NegarPlugin[];
  readonly readDeckFile?: (relPath: string) => Uint8Array | string | null;
}

function parsePluginDirectiveArg(rawArg: string): {
  arg: string;
  attrs: Record<string, string>;
} {
  const attrs: Record<string, string> = {};
  const trimmed = rawArg.trim();
  const openIdx = trimmed.indexOf("{");
  const closeIdx = trimmed.lastIndexOf("}");
  if (openIdx === -1 || closeIdx <= openIdx) {
    return { arg: trimmed, attrs };
  }
  const attrStr = trimmed.slice(openIdx + 1, closeIdx).trim();
  const arg = `${trimmed.slice(0, openIdx)} ${trimmed.slice(closeIdx + 1)}`.trim();
  const tokenRe = /([A-Za-z_][A-Za-z0-9_-]*)=("([^"]*)"|'([^']*)'|([^\s}]+))/g;
  let match: RegExpExecArray | null = tokenRe.exec(attrStr);
  while (match !== null) {
    const key = match[1];
    const value = match[3] ?? match[4] ?? match[5] ?? "";
    if (key) {
      attrs[key] = value;
    }
    match = tokenRe.exec(attrStr);
  }
  return { arg, attrs };
}

export interface QuizSpec {
  readonly question: string;
  readonly options: readonly string[];
  readonly answerIndex: number;
  readonly answerLabel: string;
  readonly explanation?: string;
  readonly location: SourceLocation;
}

export interface ParsedSlide {
  readonly id: string;
  readonly index: number;
  readonly layout: SlideLayoutType;
  readonly dir: ResolvedDirection;
  readonly transition?: SlideTransition;
  readonly notes?: string;
  readonly columnRatios?: number[];
  readonly chrome?: Partial<SlideChrome>;
  readonly quiz?: QuizSpec;
  readonly elements: SlideElement[];
  readonly columnElements?: SlideElement[][];
  readonly animations: AnimationStep[];
  readonly location: SourceLocation;
}

export interface ParsedDeck {
  readonly metadata: DeckMetadata;
  readonly slides: ParsedSlide[];
  readonly diagnostics: Diagnostic[];
}

const mdProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

function isAsciiOrPersianDigit(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x06f0 && code <= 0x06f9) ||
    (code >= 0x0660 && code <= 0x0669)
  );
}

function isInlineWhitespace(ch: string | undefined): boolean {
  return ch === undefined || ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

function pickUnusedSentinel(text: string): string | null {
  for (let cp = 0xe000; cp <= 0xe0ff; cp += 1) {
    const ch = String.fromCharCode(cp);
    if (!text.includes(ch)) return ch;
  }
  return null;
}

function matchFenceStart(line: string): { marker: string; len: number } | null {
  let i = 0;
  while (i < line.length && i < 3 && line[i] === " ") i += 1;
  const ch = line[i];
  if (ch !== "`" && ch !== "~") return null;
  let len = 0;
  while (line[i + len] === ch) len += 1;
  if (len < 3) return null;
  return { marker: ch, len };
}

function isFenceClose(line: string, marker: string, minLen: number): boolean {
  let i = 0;
  while (i < line.length && i < 3 && line[i] === " ") i += 1;
  let len = 0;
  while (line[i + len] === marker) len += 1;
  if (len < minLen) return false;
  for (let k = i + len; k < line.length; k += 1) {
    const c = line[k];
    if (c !== " " && c !== "\t") return false;
  }
  return true;
}

/**
 * Linear-time Pandoc-style single-dollar guard so ordinary currency text like
 * "قیمت $5 تا $10" stays plain text while real math ($x$, $O(n \log n)$) and
 * escaped dollars (\$5) work identically to LaTeX/Pandoc.
 *
 * Uses a single Private Use Area sentinel character so column offsets never shift.
 */
export function maskCurrencyDollars(input: string): { text: string; sentinel: string | null } {
  if (!input.includes("$")) return { text: input, sentinel: null };
  const sentinel = pickUnusedSentinel(input);
  if (sentinel === null) return { text: input, sentinel: null };

  const out: string[] = [];
  const len = input.length;
  let i = 0;
  let activeFence: { marker: string; len: number } | null = null;
  let inDisplayMath = false;
  let atLineStart = true;

  const findClosingBackticks = (start: number, tickLen: number): number => {
    let k = start;
    while (k < len) {
      if (input[k] === "\n" && k + 1 < len && input[k + 1] === "\n") return -1;
      if (input[k] === "`") {
        let run = 0;
        while (input[k + run] === "`") run += 1;
        if (run === tickLen) return k + run;
        k += run;
      } else {
        k += 1;
      }
    }
    return -1;
  };

  while (i < len) {
    if (atLineStart) {
      const nl = input.indexOf("\n", i);
      const lineEnd = nl === -1 ? len : nl;
      const line = input.slice(i, lineEnd);
      if (activeFence) {
        out.push(input.slice(i, nl === -1 ? len : nl + 1));
        if (isFenceClose(line, activeFence.marker, activeFence.len)) {
          activeFence = null;
        }
        i = nl === -1 ? len : nl + 1;
        atLineStart = true;
        continue;
      }
      if (!inDisplayMath) {
        const fence = matchFenceStart(line);
        if (fence) {
          activeFence = fence;
          out.push(input.slice(i, nl === -1 ? len : nl + 1));
          i = nl === -1 ? len : nl + 1;
          atLineStart = true;
          continue;
        }
      }
      if (line.trimStart().startsWith("$$")) {
        const trimmed = line.trimStart();
        // Single-line `$$ ... $$` toggles on and off on the same line.
        const secondOpen = trimmed.indexOf("$$", 2);
        if (!inDisplayMath && secondOpen === -1) {
          inDisplayMath = true;
        } else if (inDisplayMath) {
          inDisplayMath = false;
        }
        out.push(input.slice(i, nl === -1 ? len : nl + 1));
        i = nl === -1 ? len : nl + 1;
        atLineStart = true;
        continue;
      }
      if (inDisplayMath) {
        out.push(input.slice(i, nl === -1 ? len : nl + 1));
        i = nl === -1 ? len : nl + 1;
        atLineStart = true;
        continue;
      }
    }

    const ch = input[i];
    if (ch === "\n") {
      out.push(ch);
      i += 1;
      atLineStart = true;
      continue;
    }
    atLineStart = false;

    if (ch === "\\" && i + 1 < len) {
      out.push(input.slice(i, i + 2));
      atLineStart = input[i + 1] === "\n";
      i += 2;
      continue;
    }

    if (ch === "`") {
      let tickLen = 0;
      while (input[i + tickLen] === "`") tickLen += 1;
      const closeEnd = findClosingBackticks(i + tickLen, tickLen);
      if (closeEnd !== -1) {
        out.push(input.slice(i, closeEnd));
        i = closeEnd;
        continue;
      }
      out.push(input.slice(i, i + tickLen));
      i += tickLen;
      continue;
    }

    if (ch !== "$") {
      out.push(ch ?? "");
      i += 1;
      continue;
    }

    let dollarLen = 0;
    while (input[i + dollarLen] === "$") dollarLen += 1;
    if (dollarLen >= 2) {
      // Preserve `$$...$$` inline display math pairs untouched.
      const closeIdx = input.indexOf("$$", i + dollarLen);
      if (closeIdx !== -1) {
        out.push(input.slice(i, closeIdx + 2));
        i = closeIdx + 2;
      } else {
        out.push(input.slice(i, i + dollarLen));
        i += dollarLen;
      }
      continue;
    }

    // Single `$`: opening delimiter must not be followed by whitespace.
    if (isInlineWhitespace(input[i + 1])) {
      out.push(sentinel);
      i += 1;
      continue;
    }

    // Scan forward to the next unescaped `$` within the same paragraph.
    let j = i + 1;
    let closePos = -1;
    let sawDoubleDollar = false;
    while (j < len) {
      const c = input[j];
      if (c === "\n") {
        let p = j + 1;
        while (p < len && (input[p] === " " || input[p] === "\t")) p += 1;
        if (p < len && input[p] === "\n") break;
        j += 1;
        continue;
      }
      if (c === "\\" && j + 1 < len) {
        j += 2;
        continue;
      }
      if (c === "`") {
        let tickLen = 0;
        while (input[j + tickLen] === "`") tickLen += 1;
        const closeEnd = findClosingBackticks(j + tickLen, tickLen);
        j = closeEnd !== -1 ? closeEnd : j + tickLen;
        continue;
      }
      if (c === "$") {
        if (input[j + 1] === "$") {
          sawDoubleDollar = true;
          break;
        }
        closePos = j;
        break;
      }
      j += 1;
    }

    if (
      !sawDoubleDollar &&
      closePos !== -1 &&
      !isInlineWhitespace(input[closePos - 1]) &&
      !isAsciiOrPersianDigit(input[closePos + 1])
    ) {
      out.push(input.slice(i, closePos + 1));
      i = closePos + 1;
      continue;
    }

    out.push(sentinel);
    if (closePos !== -1) {
      // No unescaped `$` exists strictly between `i` and `closePos`, so jump directly to `closePos` (O(n)).
      out.push(input.slice(i + 1, closePos));
      i = closePos;
    } else {
      i += 1;
    }
  }

  return { text: out.join(""), sentinel };
}

function restoreSentinelInAst(node: unknown, sentinel: string): void {
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  for (const key of ["value", "url", "alt", "title"]) {
    const val = obj[key];
    if (typeof val === "string" && val.includes(sentinel)) {
      obj[key] = val.replaceAll(sentinel, "$");
    }
  }
  const children = obj["children"];
  if (Array.isArray(children)) {
    for (const child of children) {
      restoreSentinelInAst(child, sentinel);
    }
  }
}

function parseMarkdownChunk(chunk: readonly SourceLine[]): Root {
  const joined = chunk.map((entry) => entry.text).join("\n");
  const { text, sentinel } = maskCurrencyDollars(joined);
  const tree = mdProcessor.parse(text) as Root;
  if (sentinel !== null) {
    restoreSentinelInAst(tree, sentinel);
  }
  return tree;
}

const KNOWN_HTML_TAGS = new Set([
  "a",
  "abbr",
  "address",
  "area",
  "article",
  "aside",
  "audio",
  "b",
  "base",
  "bdi",
  "bdo",
  "blockquote",
  "body",
  "br",
  "button",
  "canvas",
  "caption",
  "cite",
  "code",
  "col",
  "colgroup",
  "data",
  "datalist",
  "dd",
  "del",
  "details",
  "dfn",
  "dialog",
  "div",
  "dl",
  "dt",
  "em",
  "embed",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hgroup",
  "hr",
  "html",
  "i",
  "iframe",
  "img",
  "input",
  "ins",
  "kbd",
  "label",
  "legend",
  "li",
  "link",
  "main",
  "map",
  "mark",
  "math",
  "menu",
  "meta",
  "meter",
  "nav",
  "noscript",
  "object",
  "ol",
  "optgroup",
  "option",
  "output",
  "p",
  "param",
  "picture",
  "pre",
  "progress",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "script",
  "search",
  "section",
  "select",
  "slot",
  "small",
  "source",
  "span",
  "strong",
  "style",
  "sub",
  "summary",
  "sup",
  "svg",
  "table",
  "tbody",
  "td",
  "template",
  "textarea",
  "tfoot",
  "th",
  "thead",
  "time",
  "title",
  "tr",
  "track",
  "u",
  "ul",
  "var",
  "video",
  "wbr",
]);

/**
 * Treat non-HTML angle-bracket type parameters (e.g. `<int>`, `<T>`, `<K, V>`) as plain literal
 * text instead of dropping them as inline raw HTML. Known HTML tags (`<span>`, `<script>`, ...)
 * remain blocked with `NEG-PARSE-008`. Linear O(n) scan to avoid regex backtracking.
 */
function isGenericTypeParamToken(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 3 || !trimmed.startsWith("<") || !trimmed.endsWith(">")) {
    return false;
  }
  const inner = trimmed.slice(1, -1);
  if (inner.includes("=") || inner.includes("/")) {
    return false;
  }
  // Read leading identifier (`int`, `T`, `String`, etc.).
  const first = inner[0];
  if (first === undefined || !/[A-Za-z_]/.test(first)) {
    return false;
  }
  let i = 1;
  while (i < inner.length && /[A-Za-z0-9_]/.test(inner[i] ?? "")) {
    i += 1;
  }
  const tagName = inner.slice(0, i).toLowerCase();
  if (KNOWN_HTML_TAGS.has(tagName)) {
    return false;
  }
  // Allow only type-parameter characters in the remainder (`<K, V>`, `<List<T>>`, etc.).
  for (let k = i; k < inner.length; k += 1) {
    const ch = inner[k];
    if (ch === undefined || !/[A-Za-z0-9_.,:\s?*<>]/.test(ch)) {
      return false;
    }
  }
  return true;
}

function mergeAdjacentPlainSpans(spans: TextSpan[]): TextSpan[] {
  const merged: TextSpan[] = [];
  for (const span of spans) {
    const prev = merged[merged.length - 1];
    if (prev && !prev.style && !span.style) {
      prev.text += span.text;
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

function mergeStyle(base: InlineStyle | undefined, extra: InlineStyle): InlineStyle {
  return { ...(base ?? {}), ...extra };
}

function convertPhrasing(
  nodes: readonly PhrasingContent[],
  chunk: readonly SourceLine[],
  fallbackFile: string,
  diagnostics: Diagnostic[],
  baseStyle?: InlineStyle,
): TextSpan[] {
  const spans: TextSpan[] = [];
  for (const node of nodes) {
    switch (node.type) {
      case "text": {
        if (node.value.length > 0) {
          spans.push(baseStyle ? { text: node.value, style: baseStyle } : { text: node.value });
        }
        break;
      }
      case "inlineCode": {
        const style = mergeStyle(baseStyle, { code: true });
        spans.push({ text: node.value, style });
        break;
      }
      case "inlineMath": {
        const style = mergeStyle(baseStyle, { math: true });
        spans.push({ text: node.value, style });
        break;
      }
      case "strong": {
        spans.push(
          ...convertPhrasing(
            node.children,
            chunk,
            fallbackFile,
            diagnostics,
            mergeStyle(baseStyle, { bold: true }),
          ),
        );
        break;
      }
      case "emphasis": {
        spans.push(
          ...convertPhrasing(
            node.children,
            chunk,
            fallbackFile,
            diagnostics,
            mergeStyle(baseStyle, { italic: true }),
          ),
        );
        break;
      }
      case "delete": {
        spans.push(
          ...convertPhrasing(
            node.children,
            chunk,
            fallbackFile,
            diagnostics,
            mergeStyle(baseStyle, { strikethrough: true }),
          ),
        );
        break;
      }
      case "link": {
        const safeUrl = sanitizeHref(node.url);
        if (safeUrl === null) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PARSE-008",
              "warning",
              `Blocked unsafe link URL '${node.url}'.`,
              mapMdastLocation(chunk, node.position, fallbackFile),
              "Use an https:, http:, mailto:, fragment (#), or relative link.",
            ),
          );
          spans.push(
            ...convertPhrasing(node.children, chunk, fallbackFile, diagnostics, baseStyle),
          );
        } else {
          spans.push(
            ...convertPhrasing(
              node.children,
              chunk,
              fallbackFile,
              diagnostics,
              mergeStyle(baseStyle, { href: safeUrl }),
            ),
          );
        }
        break;
      }
      case "break": {
        spans.push(baseStyle ? { text: "\n", style: baseStyle } : { text: "\n" });
        break;
      }
      case "html": {
        if (isGenericTypeParamToken(node.value)) {
          spans.push(baseStyle ? { text: node.value, style: baseStyle } : { text: node.value });
        } else {
          diagnostics.push(
            createDiagnostic(
              "NEG-PARSE-008",
              "warning",
              "Inline raw HTML is ignored for security.",
              mapMdastLocation(chunk, node.position, fallbackFile),
              "Replace inline HTML with standard Markdown formatting.",
            ),
          );
        }
        break;
      }
      case "image": {
        // Inline images inside text fallback to alt text; standalone images become ImageElement.
        if (node.alt) {
          spans.push(baseStyle ? { text: node.alt, style: baseStyle } : { text: node.alt });
        }
        break;
      }
      default:
        break;
    }
  }
  return mergeAdjacentPlainSpans(spans);
}

type AttrFeature =
  | "animation"
  | "dir"
  | "layout"
  | "transition"
  | "highlight"
  | "code-steps"
  | "code-src"
  | "morph"
  | "chrome";
type AttrContext =
  "heading" | "paragraph" | "image" | "list-item" | "code" | "math" | "table" | "slide";

const KNOWN_CLASSES = new Set(["title-slide"]);
const ANIM_MODIFIER_KEYS = new Set(["after", "delay", "duration"]);
const CHROME_KEYS = new Set(["chrome", "header", "footer", "logo", "progress"]);

const HEADING_SUPPORTED_ATTRS = new Set<AttrFeature>([
  "animation",
  "dir",
  "layout",
  "transition",
  "morph",
  "chrome",
]);
const PARAGRAPH_SUPPORTED_ATTRS = new Set<AttrFeature>(["animation", "dir", "morph"]);
const LIST_ITEM_SUPPORTED_ATTRS = new Set<AttrFeature>(["animation", "dir"]);
const IMAGE_SUPPORTED_ATTRS = new Set<AttrFeature>(["animation", "morph"]);
const CODE_SUPPORTED_ATTRS = new Set<AttrFeature>([
  "animation",
  "highlight",
  "code-steps",
  "code-src",
  "morph",
]);
const MATH_SUPPORTED_ATTRS = new Set<AttrFeature>(["animation"]);
const TABLE_SUPPORTED_ATTRS = new Set<AttrFeature>(["animation", "dir"]);
const SLIDE_SUPPORTED_ATTRS = new Set<AttrFeature>(["dir", "layout", "transition", "chrome"]);

function warnUnsupportedAttrs(
  attrs: ParsedAttrs,
  supported: ReadonlySet<AttrFeature>,
  context: AttrContext,
  location: SourceLocation,
  diagnostics: Diagnostic[],
): void {
  const pushWarn = (msg: string, suggestion: string): void => {
    diagnostics.push(createDiagnostic("NEG-PARSE-005", "warning", msg, location, suggestion));
  };

  for (const key of Object.keys(attrs.entries)) {
    if (!KNOWN_ATTR_KEYS.has(key)) {
      pushWarn(
        `Unknown attribute '${key}' on ${context}.`,
        `Supported keys: ${[...KNOWN_ATTR_KEYS].join(", ")}.`,
      );
      continue;
    }
    if (ANIM_MODIFIER_KEYS.has(key)) {
      if (!supported.has("animation")) {
        pushWarn(
          `Attribute '${key}' is not supported on ${context}.`,
          "Remove this animation modifier or place it on an animatable element.",
        );
      } else if (attrs.entries["anim"] === undefined) {
        pushWarn(
          `Animation modifier '${key}' has no effect without 'anim=...' on ${context}.`,
          "Add an animation effect such as anim=fade or remove the modifier.",
        );
      }
    }
  }

  for (const flag of attrs.flags) {
    if (!KNOWN_ATTR_FLAGS.has(flag)) {
      pushWarn(
        `Unknown attribute flag '${flag}' on ${context}.`,
        `Supported flags: ${[...KNOWN_ATTR_FLAGS].join(", ")}.`,
      );
      continue;
    }
    if (flag === "no-chrome") {
      if (!supported.has("chrome")) {
        pushWarn(
          `Flag 'no-chrome' is only supported on slide headings or standalone slide attributes (not ${context}).`,
          "Move 'no-chrome' to the slide heading or a standalone '{no-chrome}' line.",
        );
      }
      continue;
    }
    if (!supported.has("animation")) {
      pushWarn(
        `Animation flag '${flag}' is not supported on ${context}.`,
        "Remove this flag or place it on an animatable element.",
      );
    } else if (attrs.entries["anim"] === undefined) {
      pushWarn(
        `Animation flag '${flag}' has no effect without 'anim=...' on ${context}.`,
        "Add an animation effect such as anim=fade or remove the flag.",
      );
    }
  }

  for (const cls of attrs.classes) {
    if (!KNOWN_CLASSES.has(cls)) {
      pushWarn(
        `Unsupported class '.${cls}' on ${context}.`,
        "Only '.title-slide' is supported in this version.",
      );
    } else if (!supported.has("layout")) {
      pushWarn(
        `Class '.${cls}' is only supported on slide headings or standalone slide attributes (not ${context}).`,
        "Move '.title-slide' to the slide heading.",
      );
    }
  }

  if (attrs.entries["anim"] !== undefined && !supported.has("animation")) {
    pushWarn(
      `Attribute 'anim' is not supported on ${context}.`,
      "Remove 'anim=...' or attach it to a heading, paragraph, list item, image, code block, math block, or table.",
    );
  }
  if (attrs.entries["dir"] !== undefined && !supported.has("dir")) {
    pushWarn(
      `Attribute 'dir' is not supported on ${context}.`,
      "Use 'dir=' on a slide, heading, paragraph, list item, or table.",
    );
  }
  if (attrs.entries["layout"] !== undefined && !supported.has("layout")) {
    pushWarn(
      `Attribute 'layout' is not supported on ${context}.`,
      "Move 'layout=' to the slide heading or a standalone slide attribute line.",
    );
  }
  if (attrs.entries["transition"] !== undefined && !supported.has("transition")) {
    pushWarn(
      `Attribute 'transition' is not supported on ${context}.`,
      "Move 'transition=' to the slide heading or a standalone slide attribute line.",
    );
  }
  if (
    (attrs.entries["steps"] !== undefined || attrs.entries["callout"] !== undefined) &&
    !supported.has("code-steps")
  ) {
    pushWarn(
      `Attributes 'steps' and 'callout' are only supported on fenced code blocks (not ${context}).`,
      "Move steps=/callout= to a fenced code block header.",
    );
  }
  if (
    (attrs.entries["src"] !== undefined || attrs.entries["lines"] !== undefined) &&
    !supported.has("code-src")
  ) {
    pushWarn(
      `Attributes 'src' and 'lines' are only supported on fenced code blocks (not ${context}).`,
      "Move src=/lines= to a fenced code block header.",
    );
  }
  if (attrs.entries["highlight"] !== undefined && !supported.has("highlight")) {
    pushWarn(
      `Attribute 'highlight' is only supported on fenced code blocks (not ${context}).`,
      "Remove 'highlight=' or move it to a code fence header.",
    );
  }
  for (const chromeKey of CHROME_KEYS) {
    if (attrs.entries[chromeKey] !== undefined && !supported.has("chrome")) {
      pushWarn(
        `Attribute '${chromeKey}' is only supported on slide headings or standalone slide attributes (not ${context}).`,
        `Move '${chromeKey}=...' to the slide heading or a standalone attribute line.`,
      );
    }
  }
}

function parseMetaAttrs(
  meta: string | null | undefined,
  supported: ReadonlySet<AttrFeature>,
  context: AttrContext,
  location: SourceLocation,
  diagnostics: Diagnostic[],
): ParsedAttrs | null {
  if (!meta) return null;
  const stripped = stripTrailingAttrs(meta);
  if (stripped.warningSuggestion !== undefined) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-005",
        "warning",
        `Braces look like a misspelled attribute block on line ${location.line}.`,
        location,
        stripped.warningSuggestion,
      ),
    );
    return null;
  }
  if (stripped.rawAttrs === null) return null;
  const parsed = parseAttrs(stripped.rawAttrs, location);
  diagnostics.push(...parsed.diagnostics);
  warnUnsupportedAttrs(parsed.attrs, supported, context, location, diagnostics);
  return parsed.attrs;
}

function stripAttrsFromSpans(
  spans: TextSpan[],
  location: SourceLocation,
  diagnostics: Diagnostic[],
): { spans: TextSpan[]; attrs: ParsedAttrs | null } {
  const lastIndex = spans.length - 1;
  const last = spans[lastIndex];
  if (!last || last.style?.code || last.style?.math) {
    return { spans, attrs: null };
  }
  const stripped = stripTrailingAttrs(last.text);
  if (stripped.warningSuggestion !== undefined) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-005",
        "warning",
        `Braces look like a misspelled attribute block on line ${location.line}.`,
        location,
        stripped.warningSuggestion,
      ),
    );
    return { spans, attrs: null };
  }
  if (stripped.rawAttrs === null) {
    return { spans, attrs: null };
  }
  const { attrs, diagnostics: attrDiags } = parseAttrs(stripped.rawAttrs, location);
  diagnostics.push(...attrDiags);
  const updated = spans.slice(0, lastIndex);
  if (stripped.text.length > 0) {
    updated.push(last.style ? { text: stripped.text, style: last.style } : { text: stripped.text });
  }
  return { spans: updated, attrs };
}

function sortDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  return [...diagnostics].sort((a, b) => {
    const fileA = a.location.file ?? "";
    const fileB = b.location.file ?? "";
    if (fileA !== fileB) {
      return fileA.localeCompare(fileB);
    }
    if (a.location.line !== b.location.line) {
      return a.location.line - b.location.line;
    }
    if (a.location.column !== b.location.column) {
      return a.location.column - b.location.column;
    }
    const codeCmp = a.code.localeCompare(b.code);
    if (codeCmp !== 0) {
      return codeCmp;
    }
    return a.message.localeCompare(b.message);
  });
}

function parseTableAlign(
  align: "left" | "center" | "right" | null | undefined,
): "start" | "center" | "end" | undefined {
  switch (align) {
    case "left":
      return "start";
    case "center":
      return "center";
    case "right":
      return "end";
    default:
      return undefined;
  }
}

function scanCitationSpan(
  text: string,
  hasBibliography: boolean,
  bibEntries: ReadonlyMap<string, BibEntry>,
  citationStyle: "ieee" | "apa",
  isPersian: boolean,
  refsSlideNum: number,
  citedOrder: string[],
  citedNumbers: Map<string, number>,
  location: SourceLocation,
  diagnostics: Diagnostic[],
  baseStyle: InlineStyle | undefined,
): TextSpan[] | null {
  if (!text.includes("[@")) return null;

  const out: TextSpan[] = [];
  let cursor = 0;
  let changed = false;

  while (cursor < text.length) {
    const start = text.indexOf("[@", cursor);
    if (start === -1) break;
    const end = text.indexOf("]", start + 2);
    if (end === -1) break;

    const rawInside = text.slice(start + 1, end);
    const parts = rawInside.split(";").map((p) => p.trim());
    const validKeys: string[] = [];
    let isCitationList = parts.length > 0;
    for (const part of parts) {
      if (!part.startsWith("@") || part.length < 2 || /\s/.test(part)) {
        isCitationList = false;
        break;
      }
      validKeys.push(part.slice(1));
    }

    if (!isCitationList) {
      out.push({
        text: text.slice(cursor, start + 2),
        ...(baseStyle ? { style: baseStyle } : {}),
      });
      cursor = start + 2;
      continue;
    }

    changed = true;
    if (start > cursor) {
      out.push({
        text: text.slice(cursor, start),
        ...(baseStyle ? { style: baseStyle } : {}),
      });
    }

    const labels: string[] = [];
    const ieeeNums: number[] = [];
    let anyResolved = false;
    for (const key of validKeys) {
      if (!hasBibliography) {
        diagnostics.push(
          createDiagnostic(
            "NEG-BIB-001",
            "error",
            `Citation '[@${key}]' used without a 'bibliography' file in frontmatter.`,
            location,
            "Add `bibliography: ./refs.bib` to the YAML frontmatter.",
          ),
        );
        labels.push(`?${key}`);
        continue;
      }
      const entry = bibEntries.get(key);
      if (!entry) {
        diagnostics.push(
          createDiagnostic(
            "NEG-BIB-001",
            "error",
            `Citation key '${key}' was not found in the bibliography file.`,
            location,
            `Add '@article{${key}, ...}' to your .bib file or fix the key name.`,
          ),
        );
        labels.push(`?${key}`);
        continue;
      }
      anyResolved = true;
      let num = citedNumbers.get(key);
      if (num === undefined) {
        num = citedOrder.length + 1;
        citedOrder.push(key);
        citedNumbers.set(key, num);
      }
      if (citationStyle === "apa") {
        labels.push(formatShortApaCitation(entry));
      } else if (!ieeeNums.includes(num)) {
        ieeeNums.push(num);
      }
    }

    let rendered: string;
    if (citationStyle === "apa") {
      rendered = `(${labels.join(isPersian ? "؛ " : "; ")})`;
    } else {
      // Keep multi-citations sorted numerically and separated with Persian comma `، ` in Persian decks.
      ieeeNums.sort((a, b) => a - b);
      const combined = [...ieeeNums.map(String), ...labels];
      rendered = `[${combined.join(isPersian ? "، " : ", ")}]`;
    }
    out.push({
      text: rendered,
      style: anyResolved ? { ...baseStyle, href: `#slide-${refsSlideNum}` } : { ...baseStyle },
    });
    cursor = end + 1;
  }

  if (!changed) return null;
  if (cursor < text.length) {
    out.push({
      text: text.slice(cursor),
      ...(baseStyle ? { style: baseStyle } : {}),
    });
  }
  return out;
}

function resolveCitationsInSlides(
  slides: ParsedSlide[],
  hasBibliography: boolean,
  bibEntries: ReadonlyMap<string, BibEntry>,
  metadata: DeckMetadata,
  entryFile: string,
  diagnostics: Diagnostic[],
): void {
  const citationStyle = metadata.citationStyle ?? "ieee";
  const refsSlideNum = slides.length + 1;
  const citedOrder: string[] = [];
  const citedNumbers = new Map<string, number>();
  const visitedParagraphs = new WeakSet<Paragraph>();

  const visitParagraph = (paragraph: Paragraph, loc: SourceLocation): void => {
    if (visitedParagraphs.has(paragraph)) return;
    visitedParagraphs.add(paragraph);
    const nextSpans: TextSpan[] = [];
    let replaced = false;
    for (const span of paragraph.spans) {
      if (span.style?.code || span.style?.math || span.style?.href) {
        nextSpans.push(span);
        continue;
      }
      const split = scanCitationSpan(
        span.text,
        hasBibliography,
        bibEntries,
        citationStyle,
        metadata.lang === "fa" && metadata.dir === "rtl",
        refsSlideNum,
        citedOrder,
        citedNumbers,
        loc,
        diagnostics,
        span.style,
      );
      if (split) {
        replaced = true;
        nextSpans.push(...split);
      } else {
        nextSpans.push(span);
      }
    }
    if (replaced) {
      paragraph.spans = nextSpans;
    }
  };

  const visitList = (list: ListElement): void => {
    for (const item of list.items) {
      visitParagraph(item.paragraph, item.location);
      if (item.children) {
        for (const child of item.children) visitList(child);
      }
    }
  };

  const visitElement = (el: SlideElement): void => {
    switch (el.kind) {
      case "heading":
        visitParagraph(el.paragraph, el.location);
        break;
      case "text":
        for (const p of el.paragraphs) visitParagraph(p, el.location);
        break;
      case "list":
        visitList(el);
        break;
      case "table":
        for (const cell of [...el.headers, ...el.rows.flat()]) {
          for (const p of cell.paragraphs) visitParagraph(p, el.location);
        }
        break;
      case "image":
        if (el.caption) visitParagraph(el.caption, el.location);
        break;
      default:
        break;
    }
  };

  for (const slide of slides) {
    for (const el of slide.elements) visitElement(el);
    if (slide.columnElements) {
      for (const col of slide.columnElements) {
        for (const el of col) visitElement(el);
      }
    }
  }

  if (citedOrder.length === 0) return;

  const refSlideId = `slide-${refsSlideNum}`;
  const refHeadingText = metadata.lang === "fa" ? "مراجع" : "References";
  const refLoc: SourceLocation = { line: 1, column: 1, file: entryFile };
  const refItems: ListItem[] = citedOrder.map((key, idx) => {
    const entry = bibEntries.get(key);
    const formatted = entry ? formatBibEntry(entry, citationStyle, idx + 1) : key;
    return {
      id: `${refSlideId}-ref-${idx + 1}`,
      paragraph: {
        id: `${refSlideId}-ref-p-${idx + 1}`,
        dir: metadata.dir,
        spans: [{ text: formatted }],
      },
      location: refLoc,
    };
  });

  slides.push({
    id: refSlideId,
    index: slides.length,
    layout: "content",
    dir: metadata.dir,
    ...(metadata.transition ? { transition: metadata.transition } : {}),
    elements: [
      {
        id: `${refSlideId}-heading`,
        kind: "heading",
        level: 2,
        paragraph: {
          id: `${refSlideId}-heading-p`,
          dir: metadata.dir,
          spans: [{ text: refHeadingText }],
        },
        location: refLoc,
      },
      {
        id: `${refSlideId}-list`,
        kind: "list",
        ordered: false,
        dir: "ltr",
        items: refItems.map((it) => ({
          ...it,
          paragraph: {
            ...it.paragraph,
            dir: citationStyle === "ieee" ? "auto" : metadata.dir,
          },
        })),
        location: refLoc,
      },
    ],
    animations: [],
    location: refLoc,
  });
}

function parseChartBlock(
  lines: readonly SourceLine[],
  loc: SourceLocation,
  entryFile: string,
  slideDir: Direction,
  elementId: string,
  options: ParseDeckOptions,
  diagnostics: Diagnostic[],
): ChartElement | null {
  let chartType: ChartType = "bar";
  let title: string | undefined;
  let dataPath = "";
  let xCol = "";
  let yColsRaw = "";

  for (const srcLine of lines) {
    const trimmed = srcLine.text.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) {
      diagnostics.push(
        createDiagnostic(
          "NEG-CHART-001",
          "error",
          `Invalid chart directive line '${trimmed}'. Expected 'key: value'.`,
          { line: srcLine.line, column: 1, file: srcLine.file },
          "Use keys `type`, `title`, `data`, `x`, and `y`.",
        ),
      );
      continue;
    }
    const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const value = trimmed.slice(colonIdx + 1).trim();
    if (key === "type") {
      const normalized = value.toLowerCase();
      if (normalized === "bar" || normalized === "line" || normalized === "pie") {
        chartType = normalized;
      } else {
        diagnostics.push(
          createDiagnostic(
            "NEG-CHART-001",
            "error",
            `Unsupported chart type '${value}'. Expected 'bar', 'line', or 'pie'.`,
            { line: srcLine.line, column: 1, file: srcLine.file },
            "Set `type: bar`, `type: line`, or `type: pie`.",
          ),
        );
      }
    } else if (key === "title") {
      if (value.length > 0) {
        title = value;
      }
    } else if (key === "data") {
      dataPath = value;
    } else if (key === "x") {
      xCol = value;
    } else if (key === "y") {
      yColsRaw = value;
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-CHART-002",
          "warning",
          `Unknown chart option '${key}' ignored.`,
          { line: srcLine.line, column: 1, file: srcLine.file },
          "Supported chart options are `type`, `title`, `data`, `x`, and `y`.",
        ),
      );
    }
  }

  if (dataPath.length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-CHART-001",
        "error",
        "Chart block requires a `data:` CSV file path.",
        loc,
        "Add `data: ./benchmarks.csv` inside the `::: chart` block.",
      ),
    );
    return null;
  }

  const relCheck = validateRelativePath(dataPath, entryFile);
  if (!relCheck.ok) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "error",
        `Blocked unsafe chart data path '${dataPath}': ${relCheck.reason}.`,
        loc,
        "Use a relative CSV file path inside the deck root directory.",
      ),
    );
    return null;
  }

  if (!options.includeResolver) {
    diagnostics.push(
      createDiagnostic(
        "NEG-CHART-001",
        "error",
        `Cannot load chart CSV '${dataPath}' without a sandboxed file resolver.`,
        loc,
        "Build via CLI, LSP, or VS Code preview inside a deck directory.",
      ),
    );
    return null;
  }

  const canonical = options.includeResolver.resolveCanonical(dataPath, entryFile);
  if (!canonical) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "error",
        `Chart data file '${dataPath}' escapes the deck root (symlink or unsafe path blocked).`,
        loc,
        "Move the CSV file inside the deck root directory.",
      ),
    );
    return null;
  }

  const csvText = options.includeResolver.readText(canonical);
  if (csvText === null) {
    diagnostics.push(
      createDiagnostic(
        "NEG-CHART-001",
        "error",
        `Chart CSV file not found: '${dataPath}'.`,
        loc,
        "Check the relative path to the CSV file inside the deck root.",
      ),
    );
    return null;
  }

  const parsedCsv = parseCsv(csvText, loc, "NEG-CHART-001");
  diagnostics.push(...parsedCsv.diagnostics);
  if (!parsedCsv.data) {
    return null;
  }

  const { headers, rows } = parsedCsv.data;
  const xIndex = xCol.length > 0 ? headers.indexOf(xCol) : 0;
  if (xIndex === -1) {
    diagnostics.push(
      createDiagnostic(
        "NEG-CHART-001",
        "error",
        `Chart x-axis column '${xCol}' not found in CSV headers (${headers.join(", ")}).`,
        loc,
        `Use one of the CSV header names: ${headers.join(", ")}.`,
      ),
    );
    return null;
  }

  const requestedYCols =
    yColsRaw.length > 0
      ? yColsRaw
          .split(",")
          .map((c) => c.trim())
          .filter((c) => c.length > 0)
      : headers.filter((_, idx) => idx !== xIndex);

  if (requestedYCols.length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-CHART-001",
        "error",
        "Chart requires at least one numeric `y` series column.",
        loc,
        "Specify `y: <column>` matching a numeric column in the CSV.",
      ),
    );
    return null;
  }

  let effectiveYCols = requestedYCols;
  if (chartType === "pie" && requestedYCols.length > 1) {
    diagnostics.push(
      createDiagnostic(
        "NEG-CHART-002",
        "warning",
        `Pie charts display a single series; using '${requestedYCols[0]}' and ignoring extra columns.`,
        loc,
        "Pass only one column to `y:` for pie charts, or switch `type:` to `bar` or `line`.",
      ),
    );
    effectiveYCols = [requestedYCols[0]!];
  }

  const categories = rows.map((r) => (r[xIndex] ?? "").trim());
  const series: ChartSeries[] = [];
  for (const colName of effectiveYCols) {
    const colIdx = headers.indexOf(colName);
    if (colIdx === -1) {
      diagnostics.push(
        createDiagnostic(
          "NEG-CHART-001",
          "error",
          `Chart y-axis column '${colName}' not found in CSV headers (${headers.join(", ")}).`,
          loc,
          `Use one of the CSV header names: ${headers.join(", ")}.`,
        ),
      );
      return null;
    }
    const values: number[] = [];
    for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
      const rawCell = rows[rIdx]?.[colIdx] ?? "";
      const num = parseNumericCell(rawCell);
      if (num === null) {
        diagnostics.push(
          createDiagnostic(
            "NEG-CHART-001",
            "error",
            `Non-numeric value '${rawCell}' in chart column '${colName}' (CSV row ${rIdx + 2}).`,
            loc,
            "Ensure all values in `y:` columns are finite numbers.",
          ),
        );
        return null;
      }
      if (chartType === "pie" && num < 0) {
        diagnostics.push(
          createDiagnostic(
            "NEG-CHART-001",
            "error",
            `Pie chart value '${rawCell}' in column '${colName}' (CSV row ${rIdx + 2}) cannot be negative.`,
            loc,
            "Use non-negative values for pie charts, or switch `type:` to `bar` or `line`.",
          ),
        );
        return null;
      }
      values.push(num);
    }
    series.push({ name: colName, values });
  }

  return {
    id: elementId,
    kind: "chart",
    chartType,
    ...(title !== undefined ? { title } : {}),
    categories,
    series,
    dir: slideDir,
    location: loc,
  };
}

function parseQrBlock(
  lines: readonly SourceLine[],
  loc: SourceLocation,
  slideDir: Direction,
  elementId: string,
  diagnostics: Diagnostic[],
): QrElement | null {
  let urlValue = "";
  let textValue = "";
  let label: string | undefined;
  let ecc: QrErrorCorrection = "M";

  for (const srcLine of lines) {
    const trimmed = srcLine.text.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) {
      diagnostics.push(
        createDiagnostic(
          "NEG-QR-001",
          "error",
          `Invalid QR directive line '${trimmed}'. Expected 'key: value'.`,
          { line: srcLine.line, column: 1, file: srcLine.file },
          "Use keys `url` (or `text`), optional `label`/`caption`, and optional `ecc` (`L`, `M`, `Q`, `H`).",
        ),
      );
      continue;
    }
    const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const value = trimmed.slice(colonIdx + 1).trim();
    if (key === "url") {
      urlValue = value;
    } else if (key === "text") {
      textValue = value;
    } else if (key === "label" || key === "caption") {
      if (value.length > 0) label = value;
    } else if (key === "ecc" || key === "level") {
      const upper = value.toUpperCase();
      if (upper === "L" || upper === "M" || upper === "Q" || upper === "H") {
        ecc = upper;
      } else {
        diagnostics.push(
          createDiagnostic(
            "NEG-QR-001",
            "error",
            `Invalid QR error correction level '${value}'. Expected 'L', 'M', 'Q', or 'H'.`,
            { line: srcLine.line, column: 1, file: srcLine.file },
            "Set `ecc: M` (or `L`, `Q`, `H`).",
          ),
        );
      }
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-QR-002",
          "warning",
          `Unknown QR option '${key}' ignored.`,
          { line: srcLine.line, column: 1, file: srcLine.file },
          "Supported QR options are `url`, `text`, `label`/`caption`, and `ecc`/`level`.",
        ),
      );
    }
  }

  let payload = "";
  if (urlValue.length > 0 && textValue.length > 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-QR-002",
        "warning",
        "Both `url:` and `text:` were provided in `::: qr`; using `url:`.",
        loc,
        "Specify either `url:` or `text:` inside `::: qr`.",
      ),
    );
  }
  if (urlValue.length > 0) {
    const safe = sanitizeHref(urlValue);
    if (safe === null) {
      diagnostics.push(
        createDiagnostic(
          "NEG-QR-001",
          "error",
          `Blocked unsafe QR URL '${urlValue}'.`,
          loc,
          "Use an `https:`, `http:`, or `mailto:` URL, or switch to plain offline `text:`.",
        ),
      );
      return null;
    }
    payload = safe;
  } else if (textValue.length > 0) {
    payload = textValue;
  } else {
    diagnostics.push(
      createDiagnostic(
        "NEG-QR-001",
        "error",
        "QR block requires a non-empty `url:` or `text:` value.",
        loc,
        "Add `url: https://example.com` or `text: ...` inside `::: qr`.",
      ),
    );
    return null;
  }

  let code: ReturnType<typeof generateQr>;
  try {
    code = generateQr(payload, { minCorrectionLevel: qrCorrection[ecc] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    diagnostics.push(
      createDiagnostic(
        "NEG-QR-001",
        "error",
        `Failed to encode QR code: ${msg}`,
        loc,
        "Shorten the payload or lower `ecc:` (e.g., `ecc: L`).",
      ),
    );
    return null;
  }

  const rows: string[] = [];
  for (let y = 0; y < code.size; y += 1) {
    let row = "";
    for (let x = 0; x < code.size; x += 1) {
      row += code.get(x, y) ? "1" : "0";
    }
    rows.push(row);
  }

  return {
    id: elementId,
    kind: "qr",
    payload,
    ...(label !== undefined ? { label } : {}),
    size: code.size,
    rows,
    errorCorrection: ecc,
    dir: slideDir,
    location: loc,
  };
}

function parseQuizBlock(
  lines: readonly SourceLine[],
  loc: SourceLocation,
  diagnostics: Diagnostic[],
): QuizSpec | undefined {
  let question = "";
  const options: string[] = [];
  let rawAnswer = "";
  let explanation = "";
  const persianMap: Readonly<Record<string, string>> = {
    "۰": "0",
    "۱": "1",
    "۲": "2",
    "۳": "3",
    "۴": "4",
    "۵": "5",
    "۶": "6",
    "۷": "7",
    "۸": "8",
    "۹": "9",
  };

  for (const srcLine of lines) {
    const trimmed = srcLine.text.trim();
    if (trimmed.length === 0) continue;
    if (/^(question|سؤال|سوال)\s*:/i.test(trimmed)) {
      question = trimmed.replace(/^(question|سؤال|سوال)\s*:\s*/i, "").trim();
    } else if (/^(answer|پاسخ|جواب)\s*:/i.test(trimmed)) {
      rawAnswer = trimmed.replace(/^(answer|پاسخ|جواب)\s*:\s*/i, "").trim();
    } else if (/^(explanation|توضیح)\s*:/i.test(trimmed)) {
      explanation = trimmed.replace(/^(explanation|توضیح)\s*:\s*/i, "").trim();
    } else if (/^[-*]\s+/.test(trimmed)) {
      options.push(trimmed.replace(/^[-*]\s+/, "").trim());
    }
  }

  if (question.length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-QUIZ-001",
        "error",
        "A '::: quiz' block must include a non-empty 'question:' line.",
        loc,
        "Add `question: ...` inside the `::: quiz` block.",
      ),
    );
    return undefined;
  }
  if (options.length < 2) {
    diagnostics.push(
      createDiagnostic(
        "NEG-QUIZ-001",
        "error",
        `A '::: quiz' block must include at least 2 option bullets (found ${options.length}).`,
        loc,
        "Add at least two `- ...` option lines inside `::: quiz`.",
      ),
    );
    return undefined;
  }
  if (rawAnswer.length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-QUIZ-001",
        "error",
        "A '::: quiz' block must specify an 'answer:' matching one of the options.",
        loc,
        "Add `answer: <option label or 1-based index>` inside `::: quiz`.",
      ),
    );
    return undefined;
  }

  const asciiAns = rawAnswer.replace(/[۰-۹]/g, (ch) => persianMap[ch] ?? ch);
  let answerIndex = -1;
  if (/^[1-9]\d*$/.test(asciiAns)) {
    const idx = Number.parseInt(asciiAns, 10) - 1;
    if (idx >= 0 && idx < options.length) answerIndex = idx;
  }
  if (answerIndex < 0) {
    const normAns = rawAnswer.toLowerCase();
    answerIndex = options.findIndex((opt) => {
      const lower = opt.toLowerCase();
      if (lower === normAns) return true;
      const prefixMatch = /^([^\s).:،]+)\s*[).:]/.exec(opt);
      return prefixMatch?.[1]?.toLowerCase() === normAns;
    });
  }
  if (answerIndex < 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-QUIZ-001",
        "error",
        `Quiz answer '${rawAnswer}' does not match any option.`,
        loc,
        `Use a 1-based index (1-${options.length}) or an option prefix such as the letter before ')'.`,
      ),
    );
    return undefined;
  }

  return {
    question,
    options,
    answerIndex,
    answerLabel: options[answerIndex] ?? rawAnswer,
    ...(explanation.length > 0 ? { explanation } : {}),
    location: loc,
  };
}

function inferLayout(
  elements: readonly SlideElement[],
  hasColumns: boolean,
  explicitLayout: SlideLayoutType | undefined,
  slideIndex: number,
  directiveHint?: "comparison" | "timeline" | "quiz",
  isPureBlockquote = false,
): SlideLayoutType {
  if (explicitLayout) {
    return explicitLayout;
  }
  if (directiveHint === "quiz") {
    return "quiz";
  }
  if (directiveHint === "comparison") {
    return "comparison";
  }
  if (directiveHint === "timeline") {
    return "timeline";
  }
  if (hasColumns) {
    return "two-column";
  }
  if (elements.length === 0) {
    return "blank";
  }
  if (isPureBlockquote) {
    return "quote";
  }
  const nonHeading = elements.filter((el) => el.kind !== "heading");
  const firstHeading = elements.find((el) => el.kind === "heading");

  if (
    slideIndex === 0 &&
    firstHeading?.kind === "heading" &&
    firstHeading.level === 1 &&
    nonHeading.every((el) => el.kind === "text")
  ) {
    return "title";
  }
  if (nonHeading.length === 1) {
    const only = nonHeading[0];
    if (only?.kind === "image") {
      return "image";
    }
    if (only?.kind === "table") {
      return "table";
    }
    if (only?.kind === "code") {
      return "code";
    }
  }
  return "content";
}

export function parseDeck(source: string, options: ParseDeckOptions = {}): ParsedDeck {
  const entryFile = options.file ?? "deck.md";
  const diagnostics: Diagnostic[] = [];
  const sourceLines = toSourceLines(source, entryFile);

  const frontmatter = extractFrontmatter(sourceLines);
  diagnostics.push(...frontmatter.diagnostics);

  const pluginRegistry =
    options.plugins && options.plugins.length > 0 ? createPluginRegistry(options.plugins) : null;
  if (pluginRegistry) {
    diagnostics.push(...pluginRegistry.diagnostics);
  }

  const expanded = expandIncludes(frontmatter.bodyLines, entryFile, {
    ...(options.includeResolver ? { resolver: options.includeResolver } : {}),
    ...(options.maxIncludeDepth !== undefined ? { maxDepth: options.maxIncludeDepth } : {}),
  });
  diagnostics.push(...expanded.diagnostics);

  const split = splitSlides(expanded.lines, entryFile);
  diagnostics.push(...split.diagnostics);

  let nextId = 0;
  const makeId = (prefix: string): string => {
    nextId += 1;
    return `${prefix}-${nextId}`;
  };

  const slides: ParsedSlide[] = split.slides.map((rawSlide) => {
    const slideId = `slide-${rawSlide.index + 1}`;
    const elements: SlideElement[] = [];
    const columnElements: SlideElement[][] = [];
    const noteParts: string[] = [];
    const animations: AnimationStep[] = [];
    let slideDir: ResolvedDirection = frontmatter.metadata.dir;
    let slideTransition: SlideTransition | undefined = frontmatter.metadata.transition;
    let explicitLayout: SlideLayoutType | undefined;
    let columnRatios: number[] | undefined;
    let slideChrome: Partial<SlideChrome> | undefined;
    let directiveHint: "comparison" | "timeline" | "quiz" | undefined;
    let quizSpec: QuizSpec | undefined;
    let blockquoteCount = 0;
    let nonHeadingNonBlockquoteCount = 0;

    const recordAnimation = (targetId: string, spec: ElementAnimationSpec | undefined): void => {
      if (!spec) {
        return;
      }
      animations.push({
        id: makeId("anim"),
        targetId,
        effect: spec.effect,
        trigger: spec.trigger,
        delayMs: spec.delayMs,
        durationMs: spec.durationMs,
        ...(spec.from !== undefined ? { from: spec.from } : {}),
        order: animations.length,
      });
    };

    const convertList = (
      node: List,
      chunk: readonly SourceLine[],
      defaultDir: Direction,
    ): ListElement => {
      const listLoc = mapMdastLocation(chunk, node.position, entryFile);
      const listId = makeId("list");
      const items: ListItem[] = node.children.map((item: MdastListItem) => {
        const itemLoc = mapMdastLocation(chunk, item.position, entryFile);
        const itemId = makeId("li");
        let paragraphSpans: TextSpan[] = [];
        let itemAttrs: ParsedAttrs | null = null;
        const children: ListElement[] = [];

        for (const child of item.children) {
          if (child.type === "paragraph") {
            const rawSpans = convertPhrasing(child.children, chunk, entryFile, diagnostics);
            const stripped = stripAttrsFromSpans(rawSpans, itemLoc, diagnostics);
            paragraphSpans = [...paragraphSpans, ...stripped.spans];
            if (stripped.attrs) {
              itemAttrs = stripped.attrs;
              warnUnsupportedAttrs(
                stripped.attrs,
                LIST_ITEM_SUPPORTED_ATTRS,
                "list-item",
                itemLoc,
                diagnostics,
              );
            }
          } else if (child.type === "list") {
            children.push(convertList(child, chunk, itemAttrs?.dir ?? defaultDir));
          }
        }

        recordAnimation(itemId, itemAttrs?.animation);
        const listItem: ListItem = {
          id: itemId,
          paragraph: {
            id: makeId("p"),
            spans: paragraphSpans,
            dir: itemAttrs?.dir ?? defaultDir,
          },
          location: itemLoc,
          ...(children.length > 0 ? { children } : {}),
          ...(itemAttrs?.animation ? { animation: itemAttrs.animation } : {}),
        };
        return listItem;
      });

      const listEl: ListElement = {
        id: listId,
        kind: "list",
        ordered: Boolean(node.ordered),
        items,
        dir: defaultDir,
        location: listLoc,
        ...(node.ordered && typeof node.start === "number" ? { start: node.start } : {}),
      };
      return listEl;
    };

    const convertNodes = (
      nodes: readonly RootContent[],
      chunk: readonly SourceLine[],
    ): SlideElement[] => {
      const result: SlideElement[] = [];
      let lastTableEndLine = -1;
      for (const node of nodes) {
        switch (node.type) {
          case "heading": {
            const hNode = node as Heading;
            const loc = mapMdastLocation(chunk, hNode.position, entryFile);
            const rawSpans = convertPhrasing(hNode.children, chunk, entryFile, diagnostics);
            const { spans, attrs } = stripAttrsFromSpans(rawSpans, loc, diagnostics);
            if (attrs) {
              warnUnsupportedAttrs(attrs, HEADING_SUPPORTED_ATTRS, "heading", loc, diagnostics);
            }
            if (attrs?.layout && !explicitLayout) {
              explicitLayout = attrs.layout;
            }
            if (attrs?.transition) {
              slideTransition = attrs.transition;
            }
            if (attrs?.dir && attrs.dir !== "auto") {
              slideDir = attrs.dir;
            }
            if (attrs?.chromeOverride) {
              slideChrome = { ...(slideChrome ?? {}), ...attrs.chromeOverride };
            }
            const id = makeId("heading");
            const el: HeadingElement = {
              id,
              kind: "heading",
              level: hNode.depth,
              paragraph: {
                id: makeId("p"),
                spans,
                dir: attrs?.dir ?? slideDir,
              },
              location: loc,
              ...(attrs?.animation ? { animation: attrs.animation } : {}),
              ...(attrs?.morphId ? { morphId: attrs.morphId } : {}),
            };
            recordAnimation(id, attrs?.animation);
            result.push(el);
            break;
          }
          case "paragraph": {
            const pNode = node as MdastParagraph;
            const loc = mapMdastLocation(chunk, pNode.position, entryFile);
            const firstChild = pNode.children[0];
            // Promote standalone image paragraph to ImageElement.
            if (pNode.children.length === 1 && firstChild?.type === "image") {
              const img = firstChild as Image;
              const safeUrl = sanitizeHref(img.url);
              if (safeUrl === null) {
                diagnostics.push(
                  createDiagnostic(
                    "NEG-PARSE-008",
                    "warning",
                    `Blocked unsafe image URL '${img.url}'.`,
                    loc,
                    "Use a relative path inside the deck root or an https: image URL.",
                  ),
                );
                break;
              }
              const id = makeId("img");
              const imgEl: ImageElement = {
                id,
                kind: "image",
                src: safeUrl,
                alt: img.alt ?? "",
                location: loc,
              };
              result.push(imgEl);
              break;
            }

            // Handle standalone image followed by trailing `{attrs}` text node.
            if (
              pNode.children.length === 2 &&
              firstChild?.type === "image" &&
              pNode.children[1]?.type === "text"
            ) {
              const img = firstChild as Image;
              const stripped = stripTrailingAttrs(pNode.children[1].value);
              if (stripped.rawAttrs !== null && stripped.text.length === 0) {
                const { attrs, diagnostics: attrDiags } = parseAttrs(stripped.rawAttrs, loc);
                diagnostics.push(...attrDiags);
                warnUnsupportedAttrs(attrs, IMAGE_SUPPORTED_ATTRS, "image", loc, diagnostics);
                const safeUrl = sanitizeHref(img.url);
                if (safeUrl === null) {
                  diagnostics.push(
                    createDiagnostic(
                      "NEG-PARSE-008",
                      "warning",
                      `Blocked unsafe image URL '${img.url}'.`,
                      loc,
                      "Use a relative path inside the deck root or an https: image URL.",
                    ),
                  );
                  break;
                }
                const id = makeId("img");
                const imgEl: ImageElement = {
                  id,
                  kind: "image",
                  src: safeUrl,
                  alt: img.alt ?? "",
                  location: loc,
                  ...(attrs.animation ? { animation: attrs.animation } : {}),
                  ...(attrs.morphId ? { morphId: attrs.morphId } : {}),
                };
                recordAnimation(id, attrs.animation);
                result.push(imgEl);
                break;
              }
            }

            const rawSpans = convertPhrasing(pNode.children, chunk, entryFile, diagnostics);
            const { spans, attrs } = stripAttrsFromSpans(rawSpans, loc, diagnostics);
            // Standalone attr-only paragraph (`{...}`):
            // 1) Right after a GFM table (or carrying `anim=` without slide-level keys), attach to the table.
            // 2) Otherwise treat as slide-level attributes and warn on unsupported keys.
            if (spans.length === 0 && attrs) {
              const prev = result[result.length - 1];
              const isAdjacentToTable = prev?.kind === "table" && loc.line === lastTableEndLine + 1;
              const attachToTable =
                prev?.kind === "table" &&
                (isAdjacentToTable ||
                  (attrs.animation !== undefined &&
                    attrs.transition === undefined &&
                    attrs.layout === undefined &&
                    attrs.chromeOverride === undefined));
              if (attachToTable && prev?.kind === "table") {
                warnUnsupportedAttrs(attrs, TABLE_SUPPORTED_ATTRS, "table", loc, diagnostics);
                const updatedTable: TableElement = {
                  ...prev,
                  ...(attrs.dir ? { dir: attrs.dir } : {}),
                  ...(attrs.animation ? { animation: attrs.animation } : {}),
                };
                result[result.length - 1] = updatedTable;
                recordAnimation(prev.id, attrs.animation);
                break;
              }
              warnUnsupportedAttrs(attrs, SLIDE_SUPPORTED_ATTRS, "slide", loc, diagnostics);
              if (attrs.transition) {
                slideTransition = attrs.transition;
              }
              if (attrs.layout) {
                explicitLayout = attrs.layout;
              }
              if (attrs.dir && attrs.dir !== "auto") {
                slideDir = attrs.dir;
              }
              if (attrs.chromeOverride) {
                slideChrome = { ...(slideChrome ?? {}), ...attrs.chromeOverride };
              }
              break;
            }
            if (attrs) {
              warnUnsupportedAttrs(attrs, PARAGRAPH_SUPPORTED_ATTRS, "paragraph", loc, diagnostics);
            }
            const id = makeId("text");
            const paragraph: Paragraph = {
              id: makeId("p"),
              spans,
              dir: attrs?.dir ?? slideDir,
            };
            const el: TextElement = {
              id,
              kind: "text",
              paragraphs: [paragraph],
              location: loc,
              ...(attrs?.animation ? { animation: attrs.animation } : {}),
              ...(attrs?.morphId ? { morphId: attrs.morphId } : {}),
            };
            recordAnimation(id, attrs?.animation);
            result.push(el);
            break;
          }
          case "list": {
            result.push(convertList(node as List, chunk, slideDir));
            break;
          }
          case "code": {
            const cNode = node as Code;
            const loc = mapMdastLocation(chunk, cNode.position, entryFile);
            const rawLang = (cNode.lang ?? "").trim().toLowerCase();
            if (rawLang === "mermaid") {
              const attrs = parseMetaAttrs(
                cNode.meta,
                CODE_SUPPORTED_ATTRS,
                "code",
                loc,
                diagnostics,
              );
              const bodyLoc: SourceLocation = {
                ...(loc.file ? { file: loc.file } : {}),
                line: loc.line + 1,
                column: 1,
              };
              const diagEl = parseMermaidBlock(
                normalizeNewlines(cNode.value),
                bodyLoc,
                makeId("diagram"),
                slideDir,
                diagnostics,
                attrs?.animation,
              );
              if (diagEl) {
                recordAnimation(diagEl.id, attrs?.animation);
                result.push(diagEl);
              }
              break;
            }
            const attrs = parseMetaAttrs(
              cNode.meta,
              CODE_SUPPORTED_ATTRS,
              "code",
              loc,
              diagnostics,
            );
            let normalizedCode = normalizeNewlines(cNode.value);
            if (attrs?.src !== undefined) {
              const rel = validateRelativePath(attrs.src, entryFile);
              if (!rel.ok) {
                diagnostics.push(
                  createDiagnostic(
                    "NEG-ASSET-001",
                    "error",
                    `Unsafe code source path '${attrs.src}': ${rel.reason}`,
                    loc,
                    "Use a relative path inside the deck root (no '..', drive letters, or absolute paths).",
                  ),
                );
                normalizedCode = "";
              } else if (!options.includeResolver) {
                diagnostics.push(
                  createDiagnostic(
                    "NEG-CODE-001",
                    "error",
                    `Cannot read code source '${attrs.src}' without a sandboxed file resolver.`,
                    loc,
                    "Build via CLI, LSP, or VS Code preview inside a deck directory.",
                  ),
                );
                normalizedCode = "";
              } else {
                const canonical = options.includeResolver.resolveCanonical(attrs.src, entryFile);
                if (!canonical) {
                  diagnostics.push(
                    createDiagnostic(
                      "NEG-ASSET-001",
                      "error",
                      `Code source '${attrs.src}' escapes the deck root (symlink or unsafe path blocked).`,
                      loc,
                      "Move the source file inside the deck root directory.",
                    ),
                  );
                  normalizedCode = "";
                } else {
                  const loaded = options.includeResolver.readText(canonical);
                  if (loaded === null) {
                    diagnostics.push(
                      createDiagnostic(
                        "NEG-CODE-001",
                        "error",
                        `Code source file not found: '${attrs.src}'.`,
                        loc,
                        "Check the relative file path inside the deck root.",
                      ),
                    );
                    normalizedCode = "";
                  } else {
                    if (normalizedCode.trim().length > 0) {
                      diagnostics.push(
                        createDiagnostic(
                          "NEG-CODE-002",
                          "warning",
                          `Inline body of code block is ignored because src='${attrs.src}' is set.`,
                          loc,
                          "Leave the fenced code block empty when loading from src=.",
                        ),
                      );
                    }
                    const fileLines = normalizeNewlines(loaded).split("\n");
                    if (attrs.lines) {
                      if (attrs.lines.end > fileLines.length) {
                        diagnostics.push(
                          createDiagnostic(
                            "NEG-CODE-001",
                            "error",
                            `Requested line range ${attrs.lines.start}-${attrs.lines.end} exceeds '${attrs.src}' length (${fileLines.length} lines).`,
                            loc,
                            `Keep lines= within 1-${fileLines.length}.`,
                          ),
                        );
                        normalizedCode = "";
                      } else {
                        normalizedCode = fileLines
                          .slice(attrs.lines.start - 1, attrs.lines.end)
                          .join("\n");
                      }
                    } else {
                      normalizedCode = fileLines.join("\n");
                    }
                  }
                }
              }
            } else if (attrs?.lines !== undefined) {
              diagnostics.push(
                createDiagnostic(
                  "NEG-CODE-001",
                  "warning",
                  "Attribute 'lines=' has no effect without 'src=' on a fenced code block.",
                  loc,
                  "Add src=./path/to/file or remove lines=.",
                ),
              );
            }
            const language = cNode.lang ?? "";
            const id = makeId("code");
            const codeLines = buildCodeLines(normalizedCode, language);
            const maxLine = codeLines.length;
            let validSteps: number[][] | undefined;
            if (attrs?.steps) {
              const filtered: number[][] = [];
              for (const step of attrs.steps) {
                const bad = step.find((n) => n > maxLine);
                if (bad !== undefined) {
                  diagnostics.push(
                    createDiagnostic(
                      "NEG-CODE-001",
                      "error",
                      `Code step line ${bad} exceeds code block length (${maxLine} lines).`,
                      loc,
                      `Keep all lines in steps= within 1-${maxLine}.`,
                    ),
                  );
                } else {
                  filtered.push(step);
                }
              }
              if (filtered.length > 0) validSteps = filtered;
            }
            const codeCallouts = attrs?.callouts
              ? attrs.callouts.flatMap((c, cIdx) => {
                  if (c.line > maxLine) {
                    diagnostics.push(
                      createDiagnostic(
                        "NEG-CODE-001",
                        "error",
                        `Code callout line ${c.line} exceeds code block length (${maxLine} lines).`,
                        loc,
                        `Keep all callout line numbers within 1-${maxLine}.`,
                      ),
                    );
                    return [];
                  }
                  const stepIdx = validSteps?.findIndex((s) => s.includes(c.line));
                  return [
                    {
                      id: makeId(`${id}-callout-${cIdx + 1}`),
                      line: c.line,
                      text: c.text,
                      ...(stepIdx !== undefined && stepIdx >= 0 ? { stepIndex: stepIdx } : {}),
                    },
                  ];
                })
              : undefined;
            const codeEl: CodeElement = {
              id,
              kind: "code",
              language,
              code: normalizedCode,
              lines: codeLines,
              dir: "ltr",
              location: loc,
              ...(attrs?.highlightLines ? { highlightLines: attrs.highlightLines } : {}),
              ...(validSteps ? { steps: validSteps } : {}),
              ...(codeCallouts && codeCallouts.length > 0 ? { callouts: codeCallouts } : {}),
              ...(attrs?.animation ? { animation: attrs.animation } : {}),
              ...(attrs?.morphId ? { morphId: attrs.morphId } : {}),
            };
            recordAnimation(id, attrs?.animation);
            if (validSteps) {
              for (let sIdx = 0; sIdx < validSteps.length; sIdx += 1) {
                recordAnimation(`${id}:step:${sIdx}`, {
                  effect: "fade",
                  trigger: "click",
                  delayMs: 0,
                  durationMs: 250,
                });
                if (codeCallouts) {
                  for (const c of codeCallouts) {
                    if (c.stepIndex === sIdx) {
                      recordAnimation(c.id, {
                        effect: "fade",
                        trigger: "with",
                        delayMs: 0,
                        durationMs: 250,
                      });
                    }
                  }
                }
              }
            }
            if (codeCallouts) {
              for (const c of codeCallouts) {
                if (c.stepIndex === undefined) {
                  recordAnimation(c.id, {
                    effect: "fade",
                    trigger: "click",
                    delayMs: 0,
                    durationMs: 250,
                  });
                }
              }
            }
            result.push(codeEl);
            break;
          }
          case "math": {
            const mNode = node as unknown as {
              value: string;
              meta?: string | null;
              position?: {
                start: { line: number; column: number };
                end: { line: number; column: number };
              };
            };
            const loc = mapMdastLocation(chunk, mNode.position, entryFile);
            const attrs = parseMetaAttrs(
              mNode.meta,
              MATH_SUPPORTED_ATTRS,
              "math",
              loc,
              diagnostics,
            );
            const id = makeId("math");
            const mathEl: MathElement = {
              id,
              kind: "math",
              latex: normalizeNewlines(mNode.value).trim(),
              location: loc,
              ...(attrs?.animation ? { animation: attrs.animation } : {}),
            };
            recordAnimation(id, attrs?.animation);
            result.push(mathEl);
            break;
          }
          case "table": {
            const tNode = node as Table;
            const loc = mapMdastLocation(chunk, tNode.position, entryFile);
            const aligns = tNode.align ?? [];
            const convertRow = (cells: readonly MdastTableCell[], isHeader: boolean): TableCell[] =>
              cells.map((cell, colIdx) => {
                const align = parseTableAlign(aligns[colIdx]);
                return {
                  paragraphs: [
                    {
                      id: makeId("p"),
                      spans: convertPhrasing(cell.children, chunk, entryFile, diagnostics),
                      dir: slideDir,
                    },
                  ],
                  isHeader,
                  ...(align ? { align } : {}),
                };
              });

            const headerRow = tNode.children[0];
            const rawBodyRows = tNode.children.slice(1);
            let tableAttrs: ParsedAttrs | null = null;
            let tableAttrLoc: SourceLocation = loc;
            let bodyRows = rawBodyRows;

            // `remark-gfm` absorbs an unpiped `{anim=...}` line immediately following a table
            // row as a final 1-cell row. Detect and strip it when it parses as an attribute block.
            const lastBodyRow = rawBodyRows[rawBodyRows.length - 1];
            if (lastBodyRow && lastBodyRow.children.length === 1) {
              const rowLoc = mapMdastLocation(chunk, lastBodyRow.position, entryFile);
              const rawLastLine = chunk.find((l) => l.line === rowLoc.line)?.text.trim();
              if (rawLastLine?.startsWith("{") && !rawLastLine.startsWith("|")) {
                const stripped = stripTrailingAttrs(rawLastLine);
                if (stripped.text.length === 0 && stripped.warningSuggestion !== undefined) {
                  diagnostics.push(
                    createDiagnostic(
                      "NEG-PARSE-005",
                      "warning",
                      `Braces look like a misspelled attribute block on line ${rowLoc.line}.`,
                      rowLoc,
                      stripped.warningSuggestion,
                    ),
                  );
                  bodyRows = rawBodyRows.slice(0, -1);
                } else if (stripped.text.length === 0 && stripped.rawAttrs !== null) {
                  const parsed = parseAttrs(stripped.rawAttrs, rowLoc);
                  diagnostics.push(...parsed.diagnostics);
                  tableAttrs = parsed.attrs;
                  tableAttrLoc = rowLoc;
                  bodyRows = rawBodyRows.slice(0, -1);
                }
              }
            }

            if (tableAttrs) {
              warnUnsupportedAttrs(
                tableAttrs,
                TABLE_SUPPORTED_ATTRS,
                "table",
                tableAttrLoc,
                diagnostics,
              );
            }

            const headers = headerRow ? convertRow(headerRow.children, true) : [];
            const rows = bodyRows.map((row) => convertRow(row.children, false));
            const tableId = makeId("table");
            const tableEl: TableElement = {
              id: tableId,
              kind: "table",
              headers,
              rows,
              dir: tableAttrs?.dir ?? slideDir,
              location: loc,
              ...(tableAttrs?.animation ? { animation: tableAttrs.animation } : {}),
            };
            recordAnimation(tableId, tableAttrs?.animation);
            lastTableEndLine = tNode.position?.end
              ? mapMdastLocation(
                  chunk,
                  { start: tNode.position.end, end: tNode.position.end },
                  entryFile,
                ).line
              : loc.line;
            result.push(tableEl);
            break;
          }
          case "blockquote": {
            // Convert blockquote paragraphs into text elements; track pure blockquote slides for `quote` layout.
            blockquoteCount += 1;
            const inner = convertNodes(node.children, chunk);
            result.push(...inner);
            break;
          }
          case "thematicBreak": {
            result.push({
              id: makeId("divider"),
              kind: "shape",
              shape: "divider",
              location: mapMdastLocation(chunk, node.position, entryFile),
            });
            break;
          }
          case "html": {
            diagnostics.push(
              createDiagnostic(
                "NEG-PARSE-008",
                "warning",
                "Raw HTML block is ignored for security.",
                mapMdastLocation(chunk, node.position, entryFile),
                "Use standard Markdown or Negar directives instead of raw HTML.",
              ),
            );
            break;
          }
          default: {
            // Ignore definitions/footnotes not supported in Phase 1.
            break;
          }
        }
      }
      return result;
    };

    const { segments, diagnostics: blockDiags } = parseDirectiveBlocks(
      rawSlide.lines,
      pluginRegistry?.directiveNames,
    );
    diagnostics.push(...blockDiags);

    for (const seg of segments) {
      if (seg.kind === "notes") {
        noteParts.push(
          seg.lines
            .map((l) => l.text)
            .join("\n")
            .trim(),
        );
      } else if (seg.kind === "only") {
        const activeMode: OutputMode = options.mode ?? "slide";
        if (seg.mode === activeMode) {
          const tree = parseMarkdownChunk(seg.lines);
          for (const child of tree.children) {
            if (child.type !== "heading" && child.type !== "blockquote") {
              nonHeadingNonBlockquoteCount += 1;
            }
          }
          elements.push(...convertNodes(tree.children, seg.lines));
        }
      } else if (seg.kind === "markdown" || seg.kind === "timeline") {
        if (seg.kind === "timeline") {
          directiveHint = "timeline";
        }
        const tree = parseMarkdownChunk(seg.lines);
        for (const child of tree.children) {
          if (child.type !== "heading" && child.type !== "blockquote") {
            nonHeadingNonBlockquoteCount += 1;
          }
        }
        elements.push(...convertNodes(tree.children, seg.lines));
      } else if (seg.kind === "chart") {
        nonHeadingNonBlockquoteCount += 1;
        const chartEl = parseChartBlock(
          seg.lines,
          seg.location,
          entryFile,
          slideDir,
          makeId("chart"),
          options,
          diagnostics,
        );
        if (chartEl) {
          elements.push(chartEl);
        }
      } else if (seg.kind === "memory") {
        nonHeadingNonBlockquoteCount += 1;
        const rawSource = seg.lines.map((l) => l.text).join("\n");
        const memEl = parseMemoryBlock(
          rawSource,
          seg.location,
          slideDir,
          makeId("memory"),
          diagnostics,
        );
        if (memEl) {
          elements.push(memEl);
        }
      } else if (seg.kind === "algorithm") {
        nonHeadingNonBlockquoteCount += 1;
        const rawSource = seg.lines.map((l) => l.text).join("\n");
        const algoEl = parseAlgorithmBlock(
          seg.arg,
          rawSource,
          seg.location,
          slideDir,
          makeId("algo"),
          diagnostics,
        );
        if (algoEl) {
          elements.push(algoEl);
          const stepCount =
            algoEl.algorithmType === "mergesort"
              ? (algoEl.mergeSortSteps?.length ?? 0)
              : (algoEl.bfsSteps?.length ?? 0);
          for (let sIdx = 1; sIdx < stepCount; sIdx += 1) {
            recordAnimation(`${algoEl.id}:step:${sIdx}`, {
              effect: "appear",
              trigger: "click",
              delayMs: 0,
              durationMs: 0,
            });
          }
        }
      } else if (seg.kind === "qr") {
        nonHeadingNonBlockquoteCount += 1;
        const qrEl = parseQrBlock(seg.lines, seg.location, slideDir, makeId("qr"), diagnostics);
        if (qrEl) {
          elements.push(qrEl);
        }
      } else if (seg.kind === "diagram") {
        nonHeadingNonBlockquoteCount += 1;
        const firstBodyLine = seg.lines[0];
        const bodyLoc: SourceLocation = firstBodyLine
          ? { line: firstBodyLine.line, column: 1, file: firstBodyLine.file }
          : {
              ...(seg.location.file ? { file: seg.location.file } : {}),
              line: seg.location.line + 1,
              column: 1,
            };
        const rawSource = seg.lines.map((l) => l.text).join("\n");
        const diagEl = parseMermaidBlock(
          rawSource,
          bodyLoc,
          makeId("diagram"),
          slideDir,
          diagnostics,
        );
        if (diagEl) {
          elements.push(diagEl);
        }
      } else if (seg.kind === "quiz") {
        directiveHint = "quiz";
        quizSpec = parseQuizBlock(seg.lines, seg.location, diagnostics);
        if (quizSpec) {
          recordAnimation(`${slideId}-quiz-reveal-hl`, {
            effect: "fade",
            trigger: "click",
            delayMs: 0,
            durationMs: 280,
          });
          recordAnimation(`${slideId}-quiz-reveal-badge`, {
            effect: "fade",
            trigger: "with",
            delayMs: 0,
            durationMs: 280,
          });
          if (quizSpec.explanation) {
            recordAnimation(`${slideId}-quiz-reveal-exp`, {
              effect: "fade",
              trigger: "with",
              delayMs: 0,
              durationMs: 280,
            });
          }
        }
      } else if (seg.kind === "columns" || seg.kind === "comparison") {
        if (seg.kind === "comparison") {
          directiveHint = "comparison";
        }
        columnRatios = seg.ratios;
        for (const colLines of seg.columns) {
          const tree = parseMarkdownChunk(colLines);
          const colEls = convertNodes(tree.children, colLines);
          columnElements.push(colEls);
          elements.push(...colEls);
        }
      } else if (seg.kind === "custom" && pluginRegistry) {
        const { arg, attrs } = parsePluginDirectiveArg(seg.arg);
        const body = seg.lines.map((l) => l.text).join("\n");
        const execResult = executePluginDirective(pluginRegistry, seg.name, {
          directive: seg.name,
          arg,
          args: arg,
          body,
          attrs,
          location: seg.location,
          direction: slideDir,
          makeId,
          ...(options.readDeckFile ? { readDeckFile: options.readDeckFile } : {}),
        });
        diagnostics.push(...execResult.diagnostics);
        if (execResult.elements.length > 0) {
          nonHeadingNonBlockquoteCount += execResult.elements.length;
          elements.push(...execResult.elements);
        }
      }
    }

    const isPureBlockquote = blockquoteCount === 1 && nonHeadingNonBlockquoteCount === 0;
    const layout = inferLayout(
      elements,
      columnElements.length >= 2,
      explicitLayout,
      rawSlide.index,
      directiveHint,
      isPureBlockquote,
    );

    // Security hardening: `full-bleed` accepts only safe local relative image files inside the deck root.
    let finalElements = elements;
    if (layout === "full-bleed") {
      const kept: SlideElement[] = [];
      let coverAssigned = false;
      for (const el of elements) {
        if (el.kind === "image" && !coverAssigned) {
          const checked = validateRelativePath(el.src, el.location.file ?? entryFile);
          if (!checked.ok) {
            diagnostics.push(
              createDiagnostic(
                "NEG-ASSET-001",
                "warning",
                `Blocked unsafe full-bleed image '${el.src}': ${checked.reason}. Only local relative image files inside the deck root are allowed.`,
                el.location,
                "Store the background image inside the deck directory and reference it via a relative path such as `./assets/hero.png`.",
              ),
            );
            continue;
          }
          coverAssigned = true;
          kept.push({ ...el, fit: "cover" });
          continue;
        }
        kept.push(el);
      }
      finalElements = kept;
    }

    const notes = noteParts.filter((p) => p.length > 0).join("\n\n");

    const parsedSlide: ParsedSlide = {
      id: slideId,
      index: rawSlide.index,
      layout,
      dir: slideDir,
      elements: finalElements,
      animations,
      location: rawSlide.location,
      ...(slideTransition ? { transition: slideTransition } : {}),
      ...(notes.length > 0 ? { notes } : {}),
      ...(columnRatios ? { columnRatios } : {}),
      ...(slideChrome ? { chrome: slideChrome } : {}),
      ...(quizSpec ? { quiz: quizSpec } : {}),
      ...(columnElements.length > 0 ? { columnElements } : {}),
    };
    return parsedSlide;
  });

  const bibEntries = new Map<string, BibEntry>();
  const bibSpec = frontmatter.metadata.bibliography?.trim();
  const hasBibliography = Boolean(bibSpec && bibSpec.length > 0);
  if (bibSpec && bibSpec.length > 0) {
    const bibLoc: SourceLocation = { line: 1, column: 1, file: entryFile };
    const relCheck = validateRelativePath(bibSpec, entryFile);
    if (!relCheck.ok) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-001",
          "error",
          `Blocked unsafe bibliography path '${bibSpec}': ${relCheck.reason}.`,
          bibLoc,
          "Use a relative .bib file path inside the deck root directory.",
        ),
      );
    } else if (!options.includeResolver) {
      diagnostics.push(
        createDiagnostic(
          "NEG-BIB-001",
          "error",
          `Cannot load bibliography '${bibSpec}' without a sandboxed file resolver.`,
          bibLoc,
          "Build via CLI, LSP, or VS Code preview inside a deck directory.",
        ),
      );
    } else {
      const canonical = options.includeResolver.resolveCanonical(bibSpec, entryFile);
      if (!canonical) {
        diagnostics.push(
          createDiagnostic(
            "NEG-ASSET-001",
            "error",
            `Bibliography file '${bibSpec}' escapes the deck root (symlink or unsafe path blocked).`,
            bibLoc,
            "Move the .bib file inside the deck root directory.",
          ),
        );
      } else {
        const bibText = options.includeResolver.readText(canonical);
        if (bibText === null) {
          diagnostics.push(
            createDiagnostic(
              "NEG-BIB-001",
              "error",
              `Bibliography file not found: '${bibSpec}'.`,
              bibLoc,
              "Check the relative path to the .bib file inside the deck root.",
            ),
          );
        } else {
          const parsedBib = parseBibtex(bibText, bibLoc, "NEG-BIB-001");
          diagnostics.push(...parsedBib.diagnostics);
          for (const [k, v] of parsedBib.entries.entries()) {
            bibEntries.set(k, v);
          }
        }
      }
    }
  }

  return {
    metadata: frontmatter.metadata,
    slides: (() => {
      resolveCitationsInSlides(
        slides,
        hasBibliography,
        bibEntries,
        frontmatter.metadata,
        entryFile,
        diagnostics,
      );
      return slides;
    })(),
    diagnostics: sortDiagnostics(diagnostics),
  };
}
