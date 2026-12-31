import { readdirSync, realpathSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBidiToDeck } from "@negar/bidi";
import {
  createOsIncludeResolver,
  fixArabicCharsOutsideProtected,
  isPathInsideRoot,
  lintZwnjOutsideProtected,
  resolveDeckTheme,
} from "@negar/cli";
import {
  createDiagnostic,
  type Diagnostic,
  layoutDeck,
  type Paragraph,
  parseBibtex,
  parseDeck,
  type SlideElement,
} from "@negar/core";
import { latexToOmml } from "@negar/pptx";
import { DEFAULT_THEME_ID, getTheme, listThemes, themes } from "@negar/themes";
import {
  type CodeAction,
  CodeActionKind,
  type CompletionItem,
  CompletionItemKind,
  DiagnosticSeverity,
  InsertTextFormat,
  type Diagnostic as LspDiagnostic,
  type Position,
  type Range,
  TextEdit,
} from "vscode-languageserver/node";

export interface DiagnoseOptions {
  readonly rootDir?: string;
  readonly themeId?: string;
}

export interface CompletionOptions {
  readonly rootDir?: string;
  readonly maxIncludeFiles?: number;
}

const ANIM_VALUES = [
  "appear",
  "fade",
  "fade-up",
  "fade-down",
  "fade-left",
  "fade-right",
  "fly",
  "fly-up",
  "fly-down",
  "fly-left",
  "fly-right",
];
const DIR_VALUES = ["rtl", "ltr", "auto"];
const LAYOUT_VALUES = [
  "title",
  "content",
  "two-column",
  "image",
  "table",
  "code",
  "comparison",
  "full-bleed",
  "quote",
  "timeline",
  "toc",
  "quiz",
  "blank",
];
const TRANSITION_VALUES = [
  "none",
  "fade",
  "push",
  "push-left",
  "push-right",
  "push-up",
  "push-down",
  "wipe",
  "wipe-left",
  "wipe-right",
  "split",
  "cut",
  "morph",
];
const ATTR_KEY_ITEMS = [
  { label: "anim", insertText: "anim=" },
  { label: "after", insertText: "after=" },
  { label: "delay", insertText: "delay=" },
  { label: "duration", insertText: "duration=" },
  { label: "dir", insertText: "dir=" },
  { label: "layout", insertText: "layout=" },
  { label: "transition", insertText: "transition=" },
  { label: "morph", insertText: "morph=" },
  { label: "highlight", insertText: 'highlight="1"' },
  { label: "steps", insertText: 'steps="1|2-3|4"' },
  { label: "callout", insertText: 'callout="1: توضیح"' },
  { label: "src", insertText: 'src="./code.ts"' },
  { label: "lines", insertText: "lines=1-10" },
  { label: "chrome", insertText: "chrome=false" },
  { label: "header", insertText: "header=false" },
  { label: "footer", insertText: "footer=false" },
  { label: "logo", insertText: "logo=false" },
  { label: "progress", insertText: "progress=false" },
];
const ATTR_FLAG_ITEMS = ["click", "with", "no-chrome"];
const TEMPLATE_VAR_ITEMS = [
  { label: "title", detail: "Deck title from frontmatter" },
  { label: "subtitle", detail: "Deck subtitle from frontmatter" },
  { label: "author", detail: "Deck author from frontmatter" },
  { label: "date", detail: "Resolved deck date (supports date: jalali)" },
  { label: "slide", detail: "Current 1-based slide number" },
  { label: "total", detail: "Total number of slides" },
];

function uriToPathAndFile(uri: string): { filePath: string | null; fileName: string } {
  if (uri.startsWith("file://")) {
    try {
      const p = fileURLToPath(uri);
      return { filePath: p, fileName: basename(p) };
    } catch {
      return { filePath: null, fileName: "deck.md" };
    }
  }
  return { filePath: null, fileName: basename(uri) || "deck.md" };
}

function toLspSeverity(sev: Diagnostic["severity"]): DiagnosticSeverity {
  if (sev === "error") return DiagnosticSeverity.Error;
  if (sev === "warning") return DiagnosticSeverity.Warning;
  return DiagnosticSeverity.Information;
}

function validateParagraphMath(
  p: Paragraph,
  location: { file?: string; line: number; column: number },
  themePersianFont: string,
  themeLatinFont: string,
  sizePt: number,
  color: string,
  out: Diagnostic[],
): void {
  for (const span of p.spans) {
    if (!span.style?.math) continue;
    const res = latexToOmml(span.text, {
      display: false,
      sizePt,
      color,
      persianFont: themePersianFont,
      latinFont: themeLatinFont,
    });
    if (!res.ok) {
      out.push(
        createDiagnostic(
          "NEG-MATH-001",
          "error",
          `Unsupported or invalid LaTeX math '${span.text}': ${res.reason}.`,
          location,
          "Simplify the LaTeX expression to supported OMML constructs or fix the syntax error.",
        ),
      );
    }
  }
}

function validateElementsMath(
  elements: readonly SlideElement[],
  persianFont: string,
  latinFont: string,
  bodySizePt: number,
  color: string,
  out: Diagnostic[],
): void {
  for (const el of elements) {
    if (el.kind === "math") {
      const res = latexToOmml(el.latex, {
        display: true,
        sizePt: Math.max(18, bodySizePt + 2),
        color,
        persianFont,
        latinFont,
      });
      if (!res.ok) {
        out.push(
          createDiagnostic(
            "NEG-MATH-001",
            "error",
            `Unsupported or invalid LaTeX math '${el.latex}': ${res.reason}.`,
            el.location,
            "Simplify the LaTeX expression to supported OMML constructs or fix the syntax error.",
          ),
        );
      }
    } else if (el.kind === "heading") {
      validateParagraphMath(
        el.paragraph,
        el.location,
        persianFont,
        latinFont,
        bodySizePt,
        color,
        out,
      );
    } else if (el.kind === "text") {
      for (const p of el.paragraphs) {
        validateParagraphMath(p, el.location, persianFont, latinFont, bodySizePt, color, out);
      }
    } else if (el.kind === "list") {
      for (const item of el.items) {
        validateParagraphMath(
          item.paragraph,
          item.location,
          persianFont,
          latinFont,
          bodySizePt,
          color,
          out,
        );
      }
    } else if (el.kind === "table") {
      for (const cell of [...el.headers, ...el.rows.flat()]) {
        for (const p of cell.paragraphs) {
          validateParagraphMath(p, el.location, persianFont, latinFont, bodySizePt, color, out);
        }
      }
    }
  }
}

function toLspRange(lines: readonly string[], diag: Diagnostic): Range {
  const lineIdx = Math.max(0, Math.min(Math.max(0, lines.length - 1), diag.location.line - 1));
  const lineText = lines[lineIdx] ?? "";
  const colIdx = Math.max(0, Math.min(lineText.length, diag.location.column - 1));
  const endCol =
    diag.code === "NEG-LINT-001" || diag.code === "NEG-LINT-002"
      ? Math.min(lineText.length, colIdx + 1)
      : lineText.length;
  return {
    start: { line: lineIdx, character: colIdx },
    end: { line: lineIdx, character: Math.max(colIdx, endCol) },
  };
}

/** Run parser, layout overflow, OMML math check, and Arabic Yeh/Kaf lint on live document text. */
export function diagnoseDocument(
  text: string,
  uri: string,
  options: DiagnoseOptions = {},
): LspDiagnostic[] {
  const { fileName } = uriToPathAndFile(uri);
  const lines = text.replaceAll("\r\n", "\n").split("\n");

  const parsed = parseDeck(text, {
    file: fileName,
    ...(options.rootDir ? { includeResolver: createOsIncludeResolver(options.rootDir) } : {}),
  });

  const requestedTheme = options.themeId ?? parsed.metadata.theme ?? DEFAULT_THEME_ID;
  const rawDiags: Diagnostic[] = [...parsed.diagnostics];
  const resolvedTheme = resolveDeckTheme(requestedTheme, themes, {
    ...(options.rootDir ? { rootDir: options.rootDir } : {}),
    entryFile: fileName,
    diagnostics: rawDiags,
  });
  const theme = resolvedTheme ?? getTheme(DEFAULT_THEME_ID);

  if (theme) {
    const bidi = applyBidiToDeck(parsed);
    const ir = layoutDeck(bidi, { theme });
    rawDiags.push(...ir.diagnostics);
    for (const slide of parsed.slides) {
      validateElementsMath(
        slide.elements,
        theme.typography.persianFont,
        theme.typography.latinFont,
        theme.typography.bodySizePt,
        theme.colors.ink,
        rawDiags,
      );
    }
  }

  const lint = fixArabicCharsOutsideProtected(text, fileName);
  rawDiags.push(...lint.warnings);
  const zwnj = lintZwnjOutsideProtected(text, fileName);
  rawDiags.push(...zwnj.warnings);

  const seen = new Set<string>();
  const results: LspDiagnostic[] = [];
  for (const d of rawDiags) {
    const key = `${d.location.file ?? ""}:${d.location.line}:${d.location.column}:${d.code}:${d.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({
      range: toLspRange(lines, d),
      severity: toLspSeverity(d.severity),
      code: d.code,
      source: "negar",
      message: `${d.message} (${d.suggestion})`,
      data: { suggestion: d.suggestion, code: d.code },
    });
  }
  return results;
}

function isInsideFrontmatter(lines: readonly string[], cursorLine: number): boolean {
  if ((lines[0] ?? "").trim() !== "---") return false;
  for (let i = 1; i < lines.length; i += 1) {
    if ((lines[i] ?? "").trim() === "---") {
      return cursorLine > 0 && cursorLine < i;
    }
  }
  return cursorLine > 0;
}

function collectMarkdownFiles(
  rootDir: string,
  limit: number,
  exts: readonly string[] = [".md"],
): string[] {
  const realRoot = realpathSync(rootDir);
  const out: string[] = [];
  const walk = (dir: string, depth: number): void => {
    if (depth > 4 || out.length >= limit) return;
    let entries: import("node:fs").Dirent[] = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= limit) return;
      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "out") {
        continue;
      }
      const full = join(dir, entry.name);
      let realFull: string;
      try {
        realFull = realpathSync(full);
      } catch {
        continue;
      }
      if (!isPathInsideRoot(realFull, realRoot)) continue;
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile() && exts.some((e) => entry.name.toLowerCase().endsWith(e))) {
        out.push(`./${relative(realRoot, realFull).replaceAll("\\", "/")}`);
      }
    }
  };
  walk(rootDir, 0);
  return out.sort();
}

function listItems(values: readonly string[], kind: CompletionItemKind): CompletionItem[] {
  return values.map((label) => ({ label, kind }));
}

/** Provide context-aware LSP completions for frontmatter, `{attrs}`, directives, and `@include`. */
export function getCompletions(
  text: string,
  position: Position,
  options: CompletionOptions = {},
): CompletionItem[] {
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  const line = lines[position.line] ?? "";
  const prefix = line.slice(0, position.character);

  // 1) `@include "..."` safe relative markdown file listing inside rootDir.
  if (/@include\s+["'][^"']*$/.test(prefix) && options.rootDir) {
    const files = collectMarkdownFiles(options.rootDir, options.maxIncludeFiles ?? 50);
    return files.map((f) => ({ label: f, kind: CompletionItemKind.File }));
  }

  // 2) YAML frontmatter keys & values.
  if (isInsideFrontmatter(lines, position.line)) {
    if (/^\s*theme\s*:\s*\S*$/.test(prefix)) {
      return listItems(
        listThemes().map((t) => t.id),
        CompletionItemKind.Value,
      );
    }
    if (/^\s*digits\s*:\s*\S*$/.test(prefix)) {
      return listItems(["persian", "latin", "auto"], CompletionItemKind.Value);
    }
    if (/^\s*lang\s*:\s*\S*$/.test(prefix)) {
      return listItems(["fa", "en"], CompletionItemKind.Value);
    }
    if (/^\s*aspectRatio\s*:\s*["']?[\d:]*$/.test(prefix)) {
      return listItems(['"16:9"', '"4:3"'], CompletionItemKind.Value);
    }
    if (/^\s*date\s*:\s*\S*$/.test(prefix)) {
      return [
        {
          label: "jalali",
          insertText: "jalali",
          detail: "Current Persian (Solar Hijri) date",
          kind: CompletionItemKind.Value,
        },
      ];
    }
    if (/^\s*progressBar\s*:\s*\S*$/.test(prefix)) {
      return listItems(["true", "false"], CompletionItemKind.Value);
    }
    if (/^\s*logo\s*:\s*["']?[^"']*$/.test(prefix) && options.rootDir) {
      const files = collectMarkdownFiles(options.rootDir, options.maxIncludeFiles ?? 50, [
        ".png",
        ".svg",
        ".jpg",
        ".jpeg",
      ]);
      return files.map((f) => ({ label: f, kind: CompletionItemKind.File }));
    }
    if (/^\s*citationStyle\s*:\s*\S*$/.test(prefix)) {
      return listItems(["ieee", "apa"], CompletionItemKind.Value);
    }
    if (/^\s*bibliography\s*:\s*["']?[^"']*$/.test(prefix) && options.rootDir) {
      const files = collectMarkdownFiles(options.rootDir, options.maxIncludeFiles ?? 40, [".bib"]);
      return files.map((f) => ({ label: f, kind: CompletionItemKind.File }));
    }
    if (/^\s*transition\s*:\s*\S*$/.test(prefix)) {
      return listItems(TRANSITION_VALUES, CompletionItemKind.Value);
    }
    if (/^\s*[a-zA-Z]*$/.test(prefix)) {
      return [
        { label: "title", insertText: "title: ", kind: CompletionItemKind.Property },
        { label: "author", insertText: "author: ", kind: CompletionItemKind.Property },
        { label: "date", insertText: "date: jalali", kind: CompletionItemKind.Property },
        { label: "header", insertText: 'header: ""', kind: CompletionItemKind.Property },
        {
          label: "footer",
          insertText: 'footer: "{{author}} | {{slide}}/{{total}}"',
          kind: CompletionItemKind.Property,
        },
        { label: "logo", insertText: 'logo: "./logo.png"', kind: CompletionItemKind.Property },
        {
          label: "bibliography",
          insertText: 'bibliography: "./refs.bib"',
          kind: CompletionItemKind.Property,
        },
        {
          label: "citationStyle",
          insertText: "citationStyle: ieee",
          kind: CompletionItemKind.Property,
        },
        {
          label: "progressBar",
          insertText: "progressBar: true",
          kind: CompletionItemKind.Property,
        },
        { label: "lang", insertText: "lang: fa", kind: CompletionItemKind.Property },
        { label: "digits", insertText: "digits: persian", kind: CompletionItemKind.Property },
        { label: "theme", insertText: "theme: negar-light", kind: CompletionItemKind.Property },
        { label: "transition", insertText: "transition: fade", kind: CompletionItemKind.Property },
        {
          label: "aspectRatio",
          insertText: 'aspectRatio: "16:9"',
          kind: CompletionItemKind.Property,
        },
      ];
    }
    return [];
  }

  // 3) Directive snippets after `:::` at line start.
  if (/^\s*:{1,3}\s*[a-z]*$/.test(prefix)) {
    return [
      {
        label: "::: columns 50/50",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: columns 50/50\n$1\n+++\n$2\n:::",
      },
      {
        label: "::: comparison",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: comparison\n### $1\n- $2\n+++\n### $3\n- $4\n:::",
      },
      {
        label: "::: timeline",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: timeline\n- $1 | $2\n- $3 | $4\n:::",
      },
      {
        label: "::: quiz",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: quiz\nquestion: $1\n- الف) $2\n- ب) $3\nanswer: الف\nexplanation: $4\n:::",
      },
      {
        label: "::: chart",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText:
          "::: chart\ntype: ${1|bar,line,pie|}\ntitle: $2\ndata: ./${3:data.csv}\nx: $4\ny: $5\n:::",
      },
      {
        label: "::: qr",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: qr\nurl: ${1:https://example.com}\nlabel: $2\necc: ${3|M,L,Q,H|}\n:::",
      },
      {
        label: "::: mermaid",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: mermaid\n${1|flowchart TD,flowchart RL,sequenceDiagram|}\n    $2\n:::",
      },
      {
        label: "::: diagram",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText:
          '::: diagram\nflowchart TD\n    A["$1"] --> B{"$2"}\n    B -->|"بله"| C("$3")\n:::',
      },
      {
        label: "::: only slide",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: only slide\n$1\n:::",
      },
      {
        label: "::: only handout",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: only handout\n$1\n:::",
      },
      {
        label: "::: memory",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText:
          "::: memory\ntitle: $1\nstack:\n  - ptr = ptr:arr\nheap:\n  - id: arr\n    label: $2\n    cells: [10, 20, 30]\n:::",
      },
      {
        label: "::: algorithm mergesort",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: algorithm mergesort\ntitle: $1\ninput: [38, 27, 43, 10]\n:::",
      },
      {
        label: "::: algorithm bfs",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText:
          "::: algorithm bfs\ntitle: $1\nstart: A\nedges:\n  - A -> B\n  - A -> C\n  - B -> D\n:::",
      },
      {
        label: "::: notes",
        kind: CompletionItemKind.Snippet,
        insertTextFormat: InsertTextFormat.Snippet,
        insertText: "::: notes\n$1\n:::",
      },
    ];
  }

  // 3b) Template variable completion inside `{{...}}`.
  if (/\{\{[a-zA-Z_]*$/.test(prefix)) {
    const after = line.slice(position.character);
    const hasClose = after.startsWith("}}");
    return TEMPLATE_VAR_ITEMS.map((item) => ({
      label: `{{${item.label}}}`,
      insertText: hasClose ? item.label : `${item.label}}}`,
      detail: item.detail,
      kind: CompletionItemKind.Variable,
    }));
  }

  // 3c) BibTeX citation key completion inside `[@key` or `[@k1; @k2`.
  const citeOpen = prefix.lastIndexOf("[@");
  const citeClose = prefix.lastIndexOf("]");
  if (citeOpen !== -1 && citeOpen > citeClose && options.rootDir) {
    let bibRel: string | undefined;
    const docLines = text.split(/\r?\n/);
    if (docLines[0]?.trim() === "---") {
      for (let idx = 1; idx < docLines.length; idx += 1) {
        const trimmed = (docLines[idx] ?? "").trim();
        if (trimmed === "---") break;
        if (trimmed.startsWith("bibliography:")) {
          let val = trimmed.slice("bibliography:".length).trim();
          if (
            val.length >= 2 &&
            ((val.startsWith('"') && val.endsWith('"')) ||
              (val.startsWith("'") && val.endsWith("'")))
          ) {
            val = val.slice(1, -1).trim();
          }
          if (val.length > 0) bibRel = val;
          break;
        }
      }
    }
    if (bibRel) {
      const resolver = createOsIncludeResolver(options.rootDir);
      const canonical = resolver.resolveCanonical(bibRel, "deck.md");
      const bibText = canonical ? resolver.readText(canonical) : null;
      if (bibText) {
        const parsedBib = parseBibtex(bibText, { line: 1, column: 1, file: bibRel });
        const items: CompletionItem[] = [];
        for (const entry of parsedBib.entries.values()) {
          const title = entry.fields["title"] ?? entry.key;
          const author = entry.fields["author"] ?? "";
          const year = entry.fields["year"] ?? "";
          items.push({
            label: entry.key,
            detail: [author, year].filter(Boolean).join(" • "),
            documentation: title,
            kind: CompletionItemKind.Reference,
          });
        }
        return items;
      }
    }
  }

  // 4) Inside `{...}` attribute block.
  const openBrace = prefix.lastIndexOf("{");
  const closeBrace = prefix.lastIndexOf("}");
  if (openBrace !== -1 && openBrace > closeBrace) {
    const inside = prefix.slice(openBrace + 1);
    if (/\banim=[a-z-]*$/.test(inside)) {
      return listItems(ANIM_VALUES, CompletionItemKind.EnumMember);
    }
    if (/\bdir=[a-z]*$/.test(inside)) {
      return listItems(DIR_VALUES, CompletionItemKind.EnumMember);
    }
    if (/\blayout=[a-z-]*$/.test(inside)) {
      return listItems(LAYOUT_VALUES, CompletionItemKind.EnumMember);
    }
    if (/\btransition=[a-z-]*$/.test(inside)) {
      return listItems(TRANSITION_VALUES, CompletionItemKind.EnumMember);
    }
    return [
      ...ATTR_KEY_ITEMS.map((item) => ({
        label: item.label,
        insertText: item.insertText,
        kind: CompletionItemKind.Property,
      })),
      ...ATTR_FLAG_ITEMS.map((flag) => ({
        label: flag,
        kind: CompletionItemKind.Keyword,
      })),
      { label: ".title-slide", kind: CompletionItemKind.Class },
    ];
  }

  return [];
}

function parseTypoPairs(suggestion: string): Array<{ from: string; to: string }> {
  const pairs: Array<{ from: string; to: string }> = [];
  let i = 0;
  while (i < suggestion.length) {
    const q1 = suggestion.indexOf("'", i);
    if (q1 === -1) break;
    const q2 = suggestion.indexOf("'", q1 + 1);
    if (q2 === -1) break;
    const arrow = suggestion.indexOf(" -> '", q2 + 1);
    if (arrow !== q2 + 1) {
      i = q2 + 1;
      continue;
    }
    const q3 = arrow + 5;
    const q4 = suggestion.indexOf("'", q3);
    if (q4 === -1) break;
    pairs.push({ from: suggestion.slice(q1 + 1, q2), to: suggestion.slice(q3, q4) });
    i = q4 + 1;
  }
  return pairs;
}

/** Generate LSP quick fixes for Arabic Yeh/Kaf (`NEG-LINT-001`) and misspelled attributes (`NEG-PARSE-005`). */
export function getCodeActions(
  text: string,
  uri: string,
  diagnostics: readonly LspDiagnostic[],
): CodeAction[] {
  const actions: CodeAction[] = [];
  const { fileName } = uriToPathAndFile(uri);
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  let sawArabicLint = false;

  for (const diag of diagnostics) {
    const code = typeof diag.code === "string" ? diag.code : undefined;
    if (code === "NEG-LINT-001") {
      sawArabicLint = true;
      const lineIdx = diag.range.start.line;
      const colIdx = diag.range.start.character;
      const lineText = lines[lineIdx] ?? "";
      const ch = lineText[colIdx];
      const replacement =
        ch === "\u0643" ? "\u06A9" : ch === "\u064A" || ch === "\u0649" ? "\u06CC" : null;
      if (replacement) {
        actions.push({
          title: `Replace Arabic '${ch}' with Persian '${replacement}'`,
          kind: CodeActionKind.QuickFix,
          diagnostics: [diag],
          isPreferred: true,
          edit: {
            changes: {
              [uri]: [
                TextEdit.replace(
                  {
                    start: { line: lineIdx, character: colIdx },
                    end: { line: lineIdx, character: colIdx + 1 },
                  },
                  replacement,
                ),
              ],
            },
          },
        });
      }
      continue;
    }

    if (code === "NEG-LINT-002") {
      const lineIdx = diag.range.start.line;
      const colIdx = diag.range.start.character;
      const lineText = lines[lineIdx] ?? "";
      if (lineText[colIdx] === " ") {
        const data = diag.data as { suggestion?: string } | undefined;
        const suggestion =
          data?.suggestion ?? (typeof diag.message === "string" ? diag.message : "");
        const useJoin = suggestion.startsWith("Remove space:");
        actions.push({
          title: useJoin ? "Remove stray space" : "Insert ZWNJ (half-space)",
          kind: CodeActionKind.QuickFix,
          diagnostics: [diag],
          isPreferred: true,
          edit: {
            changes: {
              [uri]: [
                TextEdit.replace(
                  {
                    start: { line: lineIdx, character: colIdx },
                    end: { line: lineIdx, character: colIdx + 1 },
                  },
                  useJoin ? "" : "\u200C",
                ),
              ],
            },
          },
        });
      }
      continue;
    }

    if (code === "NEG-PARSE-005") {
      const data = diag.data as { suggestion?: string } | undefined;
      const suggestion = data?.suggestion ?? (typeof diag.message === "string" ? diag.message : "");
      const pairs = parseTypoPairs(suggestion);
      if (pairs.length === 0) continue;
      const lineIdx = diag.range.start.line;
      const lineText = lines[lineIdx] ?? "";
      const openBrace = lineText.lastIndexOf("{");
      const closeBrace = lineText.lastIndexOf("}");
      if (openBrace === -1 || closeBrace <= openBrace) continue;

      let updated = lineText.slice(openBrace + 1, closeBrace);
      for (const pair of pairs) {
        updated = updated.replace(pair.from, pair.to);
      }
      actions.push({
        title: `Fix attribute typo: ${pairs.map((p) => `${p.from} → ${p.to}`).join(", ")}`,
        kind: CodeActionKind.QuickFix,
        diagnostics: [diag],
        isPreferred: true,
        edit: {
          changes: {
            [uri]: [
              TextEdit.replace(
                {
                  start: { line: lineIdx, character: openBrace + 1 },
                  end: { line: lineIdx, character: closeBrace },
                },
                updated,
              ),
            ],
          },
        },
      });
    }
  }

  if (sawArabicLint) {
    const fixed = fixArabicCharsOutsideProtected(text, fileName);
    if (fixed.changeCount > 0) {
      const lastLine = Math.max(0, lines.length - 1);
      const lastChar = (lines[lastLine] ?? "").length;
      actions.push({
        title: `Fix all ${fixed.changeCount} Arabic Yeh/Kaf character(s) outside code/math/URLs`,
        kind: CodeActionKind.SourceFixAll,
        edit: {
          changes: {
            [uri]: [
              TextEdit.replace(
                { start: { line: 0, character: 0 }, end: { line: lastLine, character: lastChar } },
                fixed.fixedText,
              ),
            ],
          },
        },
      });
    }
  }

  return actions;
}
