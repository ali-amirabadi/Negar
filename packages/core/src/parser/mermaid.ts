import { resolveConfig } from "@mermaid-js/core/config";
import { layered, pxProfile } from "@mermaid-js/core/layout";
import { resolveLimits } from "@mermaid-js/core/limits";
import { preprocess } from "@mermaid-js/core/preprocess";
import { tableMeasurer } from "@mermaid-js/core/text";
import { createTheme, loadedTheme } from "@mermaid-js/core/theme";
import { flowchart } from "@mermaid-js/diagram-flowchart";
import { sequence } from "@mermaid-js/diagram-sequence";
import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import type {
  DiagramEdge,
  DiagramElement,
  DiagramGroup,
  DiagramMessage,
  DiagramNode,
  DiagramNodeShape,
  DiagramNote,
  DiagramParticipant,
  DiagramSide,
  Direction,
  ElementAnimationSpec,
} from "../ir.ts";

const FA_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Linear-time HTML tag stripper and `<br>` normalizer so Mermaid labels remain plain text
 * with zero raw HTML leakage (ADR-0005 security policy) and zero ReDoS risk.
 */
export function stripHtmlAndNormalizeBreaks(input: string): string {
  const raw = stripOuterQuotes(input);
  let out = "";
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === "<") {
      const next = raw[i + 1];
      const isHtmlTagStart =
        next !== undefined &&
        ((next >= "A" && next <= "Z") ||
          (next >= "a" && next <= "z") ||
          next === "/" ||
          next === "!");
      if (isHtmlTagStart) {
        const close = raw.indexOf(">", i + 1);
        if (close !== -1) {
          const inner = raw
            .slice(i + 1, close)
            .trim()
            .toLowerCase();
          if (inner === "br" || inner === "br/" || inner === "br /") {
            out += "\n";
          }
          i = close + 1;
          continue;
        }
      }
    }
    out += ch ?? "";
    i += 1;
  }
  return out
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .trim();
}

/**
 * Strip `click` interactivity directives (external links/callbacks) while replacing each
 * removed line with an empty line so parse error line numbers stay aligned with source.
 */
export function sanitizeMermaidSource(source: string): string {
  const lines = source.split("\n");
  return lines
    .map((line) => {
      const trimmed = line.trimStart().toLowerCase();
      if (trimmed.startsWith("click ") || trimmed.startsWith("click\t")) {
        return "";
      }
      return line;
    })
    .join("\n");
}

function isIdentChar(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x30 && code <= 0x39) ||
    ch === "-" ||
    ch === "_"
  );
}

/**
 * Extract the leading Mermaid diagram keyword (skipping blank lines, YAML frontmatter,
 * and `%%` comments) for clear `NEG-MERMAID-001` diagnostics. Linear-time, regex-free.
 */
export function detectUnsupportedDiagramType(
  source: string,
): { readonly token: string; readonly lineOffset: number } | null {
  const lines = source.split("\n");
  let inFrontmatter = false;
  for (let idx = 0; idx < lines.length; idx += 1) {
    const trimmed = (lines[idx] ?? "").trim();
    if (trimmed.length === 0) continue;
    if (idx === 0 && trimmed === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === "---") inFrontmatter = false;
      continue;
    }
    if (trimmed.startsWith("%%")) continue;
    let end = 0;
    while (end < trimmed.length && isIdentChar(trimmed[end])) end += 1;
    const token = end > 0 ? trimmed.slice(0, end) : trimmed.split(/\s+/)[0] || "unknown";
    return { token, lineOffset: idx };
  }
  return null;
}

function measuredLinesToStrings(
  lines: readonly (readonly { readonly text: string }[])[],
): string[] {
  return lines.map((runs) => runs.map((r) => r.text).join(""));
}

/**
 * Wrap Mermaid's built-in tableMeasurer to give Persian/Arabic glyphs generous headroom so
 * native OOXML shapes (especially inscribed diamond text rectangles) never break words mid-word.
 */
function createPersianMeasurer(): typeof tableMeasurer {
  return {
    ...tableMeasurer,
    width(text, font, style) {
      const base = tableMeasurer.width(text, font, style);
      return FA_CHAR_RE.test(text) ? base * 1.2 + 10 : base;
    },
  };
}

const persianMeasurer = createPersianMeasurer();

function mapFlowchartShape(vertexType: string | undefined): DiagramNodeShape {
  switch (vertexType) {
    case "diamond":
    case "decision":
      return "diamond";
    case "circle":
    case "doublecircle":
    case "ellipse":
      return "ellipse";
    case "round":
    case "stadium":
      return "roundRect";
    default:
      return "rect";
  }
}

function mapFlowDirection(dir: string | undefined): "TD" | "TB" | "BT" | "LR" | "RL" | undefined {
  switch (dir?.toUpperCase()) {
    case "TD":
      return "TD";
    case "TB":
      return "TB";
    case "BT":
      return "BT";
    case "LR":
      return "LR";
    case "RL":
      return "RL";
    default:
      return undefined;
  }
}

function mapDiagramSide(side: string | undefined, fallback: DiagramSide): DiagramSide {
  if (side === "top" || side === "bottom" || side === "left" || side === "right") {
    return side;
  }
  return fallback;
}

function diagLineFromMermaid(diag: unknown, baseLoc: SourceLocation): SourceLocation {
  const rec = typeof diag === "object" && diag !== null ? (diag as Record<string, unknown>) : null;
  const span = (rec?.["span"] ?? rec?.["range"]) as Record<string, unknown> | undefined;
  const start = span?.["start"] as Record<string, unknown> | undefined;
  const ln = start?.["line"];
  const col = start?.["col"] ?? start?.["column"];
  if (typeof ln === "number" && Number.isFinite(ln) && ln >= 1) {
    return {
      ...(baseLoc.file ? { file: baseLoc.file } : {}),
      line: baseLoc.line + Math.floor(ln) - 1,
      column: typeof col === "number" && Number.isFinite(col) && col >= 1 ? Math.floor(col) : 1,
    };
  }
  return baseLoc;
}

function diagMessageFromMermaid(diag: unknown): string {
  if (typeof diag === "object" && diag !== null) {
    const msg = (diag as Record<string, unknown>)["message"];
    if (typeof msg === "string" && msg.trim().length > 0) return msg.trim();
  }
  return "Invalid Mermaid syntax.";
}

function formatMermaidLocPrefix(loc: SourceLocation): string {
  return loc.file ? `${loc.file}:${loc.line}:${loc.column}` : `${loc.line}:${loc.column}`;
}

function buildMermaidContext(
  elementId: string,
  diagramTheme: typeof flowchart.theme,
  loc: SourceLocation,
  diagnostics: Diagnostic[],
) {
  const config = resolveConfig({ securityLevel: "strict" });
  const baseSpec = loadedTheme("default");
  if (!baseSpec) {
    diagnostics.push(
      createDiagnostic(
        "NEG-MERMAID-001",
        "error",
        "Mermaid default theme is unavailable in this runtime.",
        loc,
        "Ensure @mermaid-js/core@13.0.0 is properly installed.",
      ),
    );
    return null;
  }
  const theme = createTheme(baseSpec, { diagram: diagramTheme, cssVariables: false });
  return {
    config,
    ctx: {
      config,
      measurer: persianMeasurer,
      units: pxProfile,
      theme,
      securityLevel: "strict" as const,
      idPrefix: `negar-${elementId}`,
      version: "13.0.0",
      limits: resolveLimits(config),
      layout: (graph: Parameters<typeof layered>[0]) => layered(graph, { config }),
      warn: () => {},
    },
  };
}

function emitMermaidParseErrors(
  kind: "flowchart" | "sequence",
  parseErrors: readonly unknown[],
  loc: SourceLocation,
  diagnostics: Diagnostic[],
): void {
  const suggestion =
    kind === "flowchart"
      ? "Check flowchart node, edge, and subgraph syntax (supported: flowchart TD/LR/RL/BT and graph)."
      : "Check sequenceDiagram participants, messages (->>, -->>), and notes.";
  for (const err of parseErrors) {
    const errLoc = diagLineFromMermaid(err, loc);
    diagnostics.push(
      createDiagnostic(
        "NEG-MERMAID-001",
        "error",
        `Mermaid ${kind} error at ${formatMermaidLocPrefix(errLoc)}: ${diagMessageFromMermaid(err)}`,
        errLoc,
        suggestion,
      ),
    );
  }
}

function parseFlowchartDiagram(
  sanitized: string,
  loc: SourceLocation,
  elementId: string,
  slideDir: Direction,
  animation: ElementAnimationSpec | undefined,
  diagnostics: Diagnostic[],
): DiagramElement | null {
  const runtime = buildMermaidContext(elementId, flowchart.theme, loc, diagnostics);
  if (!runtime) return null;
  const { config, ctx } = runtime;

  const parsed = flowchart.parse(sanitized, { config, preprocessed: preprocess(sanitized) });
  const parseErrors = parsed.diagnostics.filter((d) => d.severity === "error");
  if (parseErrors.length > 0) {
    emitMermaidParseErrors("flowchart", parseErrors, loc, diagnostics);
    return null;
  }

  let layout: ReturnType<typeof flowchart.layout>;
  try {
    layout = flowchart.layout(parsed.model, ctx);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    diagnostics.push(
      createDiagnostic(
        "NEG-MERMAID-001",
        "error",
        `Mermaid flowchart layout failed at ${formatMermaidLocPrefix(loc)}: ${msg}`,
        loc,
        "Simplify the flowchart graph structure and verify all node references.",
      ),
    );
    return null;
  }

  const groupTitleById = new Map<string, string>();
  for (const sg of parsed.model.subgraphs) {
    groupTitleById.set(sg.id, stripHtmlAndNormalizeBreaks(sg.title || sg.id));
  }
  const groups: DiagramGroup[] = [];
  for (const [gid, g] of layout.groups.entries()) {
    groups.push({
      id: gid,
      label: groupTitleById.get(gid) ?? gid,
      x: g.x - g.width / 2,
      y: g.y - g.height / 2,
      w: Math.max(0, g.width),
      h: Math.max(0, g.height),
    });
  }

  const vertexById = new Map(parsed.model.vertices.map((v) => [v.id, v]));
  const nodes: DiagramNode[] = [];
  for (const [nid, ln] of layout.nodes.entries()) {
    const v = vertexById.get(nid);
    if (!v) continue;
    nodes.push({
      id: nid,
      label: stripHtmlAndNormalizeBreaks(v.text || v.id),
      shape: mapFlowchartShape(v.type),
      x: ln.x - ln.width / 2,
      y: ln.y - ln.height / 2,
      w: Math.max(1, ln.width),
      h: Math.max(1, ln.height),
    });
  }

  const edgeMetaById = new Map<
    string,
    {
      source: string;
      target: string;
      label: string;
      stroke: "normal" | "thick" | "dotted";
      arrowEnd: boolean;
      arrowStart: boolean;
    }
  >();
  for (const ev of layout.flow?.edges ?? []) {
    const stroke =
      ev.edge.stroke === "thick" || ev.edge.stroke === "dotted" ? ev.edge.stroke : "normal";
    edgeMetaById.set(ev.id, {
      source: ev.source,
      target: ev.target,
      label: stripHtmlAndNormalizeBreaks(ev.edge.text ?? ""),
      stroke,
      arrowEnd: ev.edge.type !== "arrow_open",
      arrowStart:
        ev.edge.type === "double_arrow_point" ||
        ev.edge.type === "double_arrow_circle" ||
        ev.edge.type === "double_arrow_cross",
    });
  }

  const edges: DiagramEdge[] = [];
  for (const [eid, le] of layout.edges.entries()) {
    const meta = edgeMetaById.get(eid);
    if (!meta) continue;
    edges.push({
      id: eid,
      source: meta.source,
      target: meta.target,
      sourceSide: mapDiagramSide(le.ports.source, "bottom"),
      targetSide: mapDiagramSide(le.ports.target, "top"),
      ...(meta.label.length > 0 ? { label: meta.label } : {}),
      ...(le.label ? { labelX: le.label.x, labelY: le.label.y } : {}),
      stroke: meta.stroke,
      arrowStart: meta.arrowStart,
      arrowEnd: meta.arrowEnd,
    });
  }

  const fcDir = mapFlowDirection(layout.direction);
  return {
    id: elementId,
    kind: "diagram",
    diagramType: "flowchart",
    width: Math.max(1, layout.width),
    height: Math.max(1, layout.height),
    offsetX: 0,
    offsetY: 0,
    ...(fcDir ? { flowchartDirection: fcDir } : {}),
    groups,
    nodes,
    edges,
    dir: slideDir,
    ...(animation ? { animation } : {}),
    location: loc,
  };
}

function parseSequenceDiagram(
  sanitized: string,
  loc: SourceLocation,
  elementId: string,
  slideDir: Direction,
  animation: ElementAnimationSpec | undefined,
  diagnostics: Diagnostic[],
): DiagramElement | null {
  const runtime = buildMermaidContext(elementId, sequence.theme, loc, diagnostics);
  if (!runtime) return null;
  const { config, ctx } = runtime;

  const parsed = sequence.parse(sanitized, { config, preprocessed: preprocess(sanitized) });
  const parseErrors = parsed.diagnostics.filter((d) => d.severity === "error");
  if (parseErrors.length > 0) {
    emitMermaidParseErrors("sequence", parseErrors, loc, diagnostics);
    return null;
  }

  let layout: ReturnType<typeof sequence.layout>;
  try {
    layout = sequence.layout(parsed.model, ctx);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    diagnostics.push(
      createDiagnostic(
        "NEG-MERMAID-001",
        "error",
        `Mermaid sequence layout failed at ${formatMermaidLocPrefix(loc)}: ${msg}`,
        loc,
        "Simplify the sequence diagram and check participant references.",
      ),
    );
    return null;
  }

  const participants: DiagramParticipant[] = layout.participants.map((p) => ({
    id: p.id,
    label: stripHtmlAndNormalizeBreaks(measuredLinesToStrings(p.label.lines).join(" ")),
    x: p.x,
    w: Math.max(1, p.width),
    topY: p.top,
    ...(p.bottom !== undefined ? { bottomY: p.bottom } : {}),
    h: Math.max(1, p.height),
    lifelineX: p.lifeline.x,
    lifelineY1: p.lifeline.y1,
    lifelineY2: p.lifeline.y2,
  }));

  const messages: DiagramMessage[] = layout.messages.map((m, idx) => {
    const rawLabel = m.label ? measuredLinesToStrings(m.label.text.lines).join(" ") : "";
    const label = stripHtmlAndNormalizeBreaks(rawLabel);
    return {
      id: `msg-${idx + 1}`,
      from: m.from,
      to: m.to,
      ...(label.length > 0 ? { label } : {}),
      startX: m.startX,
      stopX: m.stopX,
      y: m.y,
      dotted: m.arrow.includes("dotted"),
      bidirectional: m.arrow.includes("bidirectional"),
      ...(m.self ? { selfRight: m.self.right, selfBottom: m.self.bottom } : {}),
    };
  });

  const notes: DiagramNote[] = layout.notes.map((n, idx) => ({
    id: `note-${idx + 1}`,
    lines: measuredLinesToStrings(n.label.text.lines).map(stripHtmlAndNormalizeBreaks),
    x: n.x,
    y: n.y,
    w: Math.max(1, n.width),
    h: Math.max(1, n.height),
  }));

  return {
    id: elementId,
    kind: "diagram",
    diagramType: "sequence",
    width: Math.max(1, layout.bounds.width),
    height: Math.max(1, layout.bounds.height),
    offsetX: layout.bounds.x,
    offsetY: layout.bounds.y,
    participants,
    messages,
    notes,
    dir: slideDir,
    ...(animation ? { animation } : {}),
    location: loc,
  };
}

/**
 * Parse and lay out a Mermaid v13 diagram (`flowchart`/`graph` or `sequenceDiagram` only;
 * `stateDiagram` deferred per ADR-0005) synchronously into a canonical `DiagramElement`.
 * Browser-safe: zero `node:` imports.
 */
export function parseMermaidBlock(
  rawSource: string,
  loc: SourceLocation,
  elementId: string,
  slideDir: Direction,
  diagnostics: Diagnostic[],
  animation?: ElementAnimationSpec,
): DiagramElement | null {
  if (rawSource.trim().length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-MERMAID-001",
        "error",
        `Empty Mermaid diagram block at ${formatMermaidLocPrefix(loc)}.`,
        loc,
        "Provide a `flowchart TD` (or `LR`/`RL`/`BT`), `graph`, or `sequenceDiagram` definition.",
      ),
    );
    return null;
  }

  const sanitized = sanitizeMermaidSource(rawSource);
  if (flowchart.detector(sanitized)) {
    return parseFlowchartDiagram(sanitized, loc, elementId, slideDir, animation, diagnostics);
  }
  if (sequence.detector(sanitized)) {
    return parseSequenceDiagram(sanitized, loc, elementId, slideDir, animation, diagnostics);
  }

  const detected = detectUnsupportedDiagramType(sanitized);
  const token = detected?.token ?? "unknown";
  const errLoc: SourceLocation = {
    ...(loc.file ? { file: loc.file } : {}),
    line: loc.line + (detected?.lineOffset ?? 0),
    column: 1,
  };
  const isState = token.toLowerCase().startsWith("statediagram");
  const detail = isState
    ? `Mermaid diagram type '${token}' is deferred for a future release`
    : `Unsupported Mermaid diagram type '${token}'`;
  diagnostics.push(
    createDiagnostic(
      "NEG-MERMAID-001",
      "error",
      `${detail} at ${formatMermaidLocPrefix(errLoc)}. Supported types: flowchart (TD/TB/BT/LR/RL), graph, sequenceDiagram.`,
      errLoc,
      "Use `flowchart TD` (or `LR`/`RL`/`BT`), `graph`, or `sequenceDiagram`.",
    ),
  );
  return null;
}
