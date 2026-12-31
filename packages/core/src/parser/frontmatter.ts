import { parseDocument } from "yaml";
import { createDiagnostic, type Diagnostic } from "../diagnostics.ts";
import {
  type CardinalDirection,
  CardinalDirectionSchema,
  CitationStyleSchema,
  type DeckMetadata,
  DigitsModeSchema,
  DirectionSchema,
  type SlideTransition,
  SlideTransitionTypeSchema,
} from "../ir.ts";
import { AspectRatioSchema } from "../theme.ts";
import { isSlideSeparator, lineLocation, type SourceLine } from "./source-lines.ts";

export interface FrontmatterResult {
  readonly metadata: DeckMetadata;
  readonly bodyLines: SourceLine[];
  readonly diagnostics: Diagnostic[];
}

export const DEFAULT_TRANSITION_DURATION_MS = 400;
export const DEFAULT_MORPH_DURATION_MS = 800;

export function parseTransitionString(value: string): SlideTransition | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  const typeResult = SlideTransitionTypeSchema.safeParse(normalized);
  if (typeResult.success) {
    return {
      type: typeResult.data,
      durationMs:
        typeResult.data === "none"
          ? 0
          : typeResult.data === "morph"
            ? DEFAULT_MORPH_DURATION_MS
            : DEFAULT_TRANSITION_DURATION_MS,
    };
  }
  // Support directional shorthand like "push-left" or "wipe-right".
  const parts = normalized.split("-");
  if (parts.length === 2) {
    const typeCheck = SlideTransitionTypeSchema.safeParse(parts[0]);
    const dirCheck = CardinalDirectionSchema.safeParse(parts[1]);
    if (typeCheck.success && dirCheck.success) {
      return {
        type: typeCheck.data,
        durationMs: typeCheck.data === "none" ? 0 : DEFAULT_TRANSITION_DURATION_MS,
        direction: dirCheck.data,
      };
    }
  }
  return null;
}

export function defaultMetadata(): DeckMetadata {
  return {
    lang: "fa",
    dir: "rtl",
    digits: "persian",
    theme: "negar-light",
    aspectRatio: "16:9",
  };
}

function isLikelyYamlLine(line: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_-]*\s*:/.test(line.trim());
}

export function extractFrontmatter(lines: readonly SourceLine[]): FrontmatterResult {
  const diagnostics: Diagnostic[] = [];
  const metadata: DeckMetadata = defaultMetadata();
  const first = lines[0];

  if (!first || !isSlideSeparator(first.text)) {
    return { metadata, bodyLines: [...lines], diagnostics };
  }

  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    const current = lines[i];
    if (current && isSlideSeparator(current.text)) {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex === -1) {
    const hasYaml = lines.slice(1).some((entry) => isLikelyYamlLine(entry.text));
    if (hasYaml) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-001",
          "error",
          "Unclosed YAML frontmatter block.",
          lineLocation(first, 1, 4),
          "Add a closing '---' line after the frontmatter fields.",
        ),
      );
      return { metadata, bodyLines: [], diagnostics };
    }
    return { metadata, bodyLines: [...lines], diagnostics };
  }

  const yamlLines = lines.slice(1, closingIndex);
  const bodyLines = lines.slice(closingIndex + 1);
  const yamlText = yamlLines.map((l) => l.text).join("\n");

  if (yamlText.trim().length === 0) {
    return { metadata, bodyLines, diagnostics };
  }

  const doc = parseDocument(yamlText, {
    schema: "core",
    uniqueKeys: true,
    prettyErrors: false,
  });

  if (doc.errors.length > 0) {
    for (const err of doc.errors) {
      const pos = err.linePos?.[0];
      const sourceLine = pos ? yamlLines[pos.line - 1] : undefined;
      const lineNum = sourceLine ? sourceLine.line : first.line + 1;
      const colNum = pos ? pos.col : 1;
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-001",
          "error",
          `Invalid YAML frontmatter: ${err.message}`,
          { line: lineNum, column: Math.max(1, colNum), file: first.file },
          "Fix the YAML syntax in the frontmatter header between the two '---' lines.",
        ),
      );
    }
    return { metadata, bodyLines, diagnostics };
  }

  const raw = doc.toJS({ maxAliasCount: 10 }) as unknown;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-001",
        "error",
        "Frontmatter must be a YAML mapping of key/value fields.",
        lineLocation(first, 1, 4),
        "Define metadata as `key: value` pairs (e.g. `title: My Deck`).",
      ),
    );
    return { metadata, bodyLines, diagnostics };
  }

  const record = raw as Record<string, unknown>;
  const fieldLine = (key: string): SourceLine => {
    const found = yamlLines.find((entry) => new RegExp(`^\\s*${key}\\s*:`).test(entry.text));
    return found ?? first;
  };

  // Security boundary (ADR-0004): Markdown frontmatter must never load or execute plugins.
  if (record["plugins"] !== undefined) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PLUGIN-001",
        "warning",
        "Frontmatter field 'plugins' is ignored for security. Markdown decks cannot load or execute plugins.",
        lineLocation(fieldLine("plugins")),
        "Pass trusted plugins explicitly via CLI '--plugin <path>' or VS Code setting 'negar.trustedPlugins'.",
      ),
    );
  }

  for (const key of [
    "title",
    "subtitle",
    "author",
    "date",
    "theme",
    "header",
    "footer",
    "logo",
    "bibliography",
  ] as const) {
    const value = record[key];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value === "string" || typeof value === "number") {
      const str = String(value).trim();
      if (key === "theme" && str.length === 0) {
        diagnostics.push(
          createDiagnostic(
            "NEG-PARSE-002",
            "error",
            "Frontmatter field 'theme' cannot be empty.",
            lineLocation(fieldLine(key)),
            "Provide a theme id such as 'negar-light' or 'negar-dark'.",
          ),
        );
      } else {
        metadata[key] = str;
      }
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Frontmatter field '${key}' must be a string.`,
          lineLocation(fieldLine(key)),
          `Set '${key}' to a plain string value.`,
        ),
      );
    }
  }

  if (record["citationStyle"] !== undefined) {
    const parsedStyle = CitationStyleSchema.safeParse(
      typeof record["citationStyle"] === "string"
        ? record["citationStyle"].trim().toLowerCase()
        : record["citationStyle"],
    );
    if (!parsedStyle.success) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Invalid citationStyle '${String(record["citationStyle"])}'.`,
          lineLocation(fieldLine("citationStyle")),
          "Use 'ieee' or 'apa' for frontmatter 'citationStyle'.",
        ),
      );
    } else {
      metadata.citationStyle = parsedStyle.data;
    }
  }

  if (record["progressBar"] !== undefined) {
    if (typeof record["progressBar"] === "boolean") {
      metadata.progressBar = record["progressBar"];
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Frontmatter field 'progressBar' must be a boolean (true or false).`,
          lineLocation(fieldLine("progressBar")),
          "Set `progressBar: true` or `progressBar: false`.",
        ),
      );
    }
  }

  if (record["lang"] !== undefined) {
    if (record["lang"] === "fa" || record["lang"] === "en") {
      metadata.lang = record["lang"];
      metadata.dir = record["lang"] === "fa" ? "rtl" : "ltr";
      metadata.digits = record["lang"] === "fa" ? "persian" : "latin";
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Unsupported lang '${String(record["lang"])}'.`,
          lineLocation(fieldLine("lang")),
          "Use 'fa' or 'en' for frontmatter 'lang'.",
        ),
      );
    }
  }

  if (record["dir"] !== undefined) {
    const parsedDir = DirectionSchema.safeParse(record["dir"]);
    if (!parsedDir.success) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Invalid dir '${String(record["dir"])}'.`,
          lineLocation(fieldLine("dir")),
          "Use 'rtl', 'ltr', or 'auto'.",
        ),
      );
    } else if (parsedDir.data !== "auto") {
      metadata.dir = parsedDir.data;
    }
  }

  if (record["digits"] !== undefined) {
    const parsedDigits = DigitsModeSchema.safeParse(record["digits"]);
    if (!parsedDigits.success) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Invalid digits mode '${String(record["digits"])}'.`,
          lineLocation(fieldLine("digits")),
          "Use 'persian', 'latin', or 'auto'.",
        ),
      );
    } else {
      metadata.digits = parsedDigits.data;
    }
  }

  if (record["aspectRatio"] !== undefined) {
    const parsedRatio = AspectRatioSchema.safeParse(record["aspectRatio"]);
    if (!parsedRatio.success) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          `Unsupported aspectRatio '${String(record["aspectRatio"])}'.`,
          lineLocation(fieldLine("aspectRatio")),
          "Use '16:9' or '4:3'.",
        ),
      );
    } else {
      metadata.aspectRatio = parsedRatio.data;
    }
  }

  if (record["transition"] !== undefined) {
    const rawTransition = record["transition"];
    if (typeof rawTransition === "string") {
      const parsed = parseTransitionString(rawTransition);
      if (!parsed) {
        diagnostics.push(
          createDiagnostic(
            "NEG-PARSE-002",
            "error",
            `Unknown slide transition '${rawTransition}'.`,
            lineLocation(fieldLine("transition")),
            "Use one of: none, fade, push, wipe, split, cut (optionally with -left/-right/-up/-down).",
          ),
        );
      } else {
        metadata.transition = parsed;
      }
    } else if (
      typeof rawTransition === "object" &&
      rawTransition !== null &&
      !Array.isArray(rawTransition)
    ) {
      const obj = rawTransition as Record<string, unknown>;
      const typeCheck = SlideTransitionTypeSchema.safeParse(obj["type"]);
      const durationRaw = obj["durationMs"];
      const durationMs =
        typeof durationRaw === "number" && Number.isInteger(durationRaw) && durationRaw >= 0
          ? durationRaw
          : DEFAULT_TRANSITION_DURATION_MS;
      const dirRaw = obj["direction"];
      let direction: CardinalDirection | undefined;
      if (dirRaw !== undefined) {
        const dirCheck = CardinalDirectionSchema.safeParse(dirRaw);
        if (!dirCheck.success) {
          diagnostics.push(
            createDiagnostic(
              "NEG-PARSE-002",
              "error",
              `Invalid transition direction '${String(dirRaw)}'.`,
              lineLocation(fieldLine("transition")),
              "Use 'left', 'right', 'up', or 'down'.",
            ),
          );
        } else {
          direction = dirCheck.data;
        }
      }
      if (!typeCheck.success) {
        diagnostics.push(
          createDiagnostic(
            "NEG-PARSE-002",
            "error",
            `Invalid transition.type '${String(obj["type"])}'.`,
            lineLocation(fieldLine("transition")),
            "Use one of: none, fade, push, wipe, split, cut.",
          ),
        );
      } else {
        const transition: SlideTransition = { type: typeCheck.data, durationMs };
        if (direction !== undefined) {
          transition.direction = direction;
        }
        metadata.transition = transition;
      }
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-002",
          "error",
          "Frontmatter field 'transition' must be a string or { type, durationMs, direction } object.",
          lineLocation(fieldLine("transition")),
          "Example: `transition: fade` or `transition: { type: push, durationMs: 500 }`.",
        ),
      );
    }
  }

  return { metadata, bodyLines, diagnostics };
}
