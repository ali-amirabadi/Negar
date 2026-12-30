import { describe, expect, it } from "vitest";
import {
  detectUnsupportedDiagramType,
  layoutDeck,
  parseDeck,
  sanitizeMermaidSource,
  stripHtmlAndNormalizeBreaks,
  validateDeckIR,
} from "./index.ts";
import type { ThemeTokens } from "./theme.ts";

const LIGHT_THEME: ThemeTokens = {
  id: "test-light",
  name: "Test Light",
  mode: "light",
  rtlMirror: true,
  slideSize: { widthIn: 13.333, heightIn: 7.5 },
  colors: {
    background: "#FAF7F2",
    surface: "#FFFFFF",
    surfaceAlt: "#F1ECE4",
    ink: "#1E1B4B",
    inkMuted: "#5B587A",
    primary: "#6D4AFF",
    secondary: "#14B8A6",
    accent: "#F5A524",
    border: "#DDD6CC",
    codeBackground: "#1E1B4B",
    codeBorder: "#312E81",
    codeInk: "#F8FAFC",
    tableHeaderBg: "#1E1B4B",
    tableHeaderInk: "#FFFFFF",
    tableStripeBg: "#F4F0E9",
    error: "#DC2626",
    warning: "#B45309",
  },
  typography: {
    persianFont: "Vazirmatn",
    latinFont: "Sora",
    codeFont: "Courier New",
    codeFontAdvanceRatio: 0.6001,
    titleSizePt: 38,
    subtitleSizePt: 20,
    headingSizePt: 26,
    bodySizePt: 18,
    codeSizePt: 14,
    tableSizePt: 14,
    captionSizePt: 12,
    lineHeight: 1.4,
    codeLineHeight: 1.45,
  },
  spacing: {
    marginTopIn: 0.6,
    marginRightIn: 0.7,
    marginBottomIn: 0.6,
    marginLeftIn: 0.7,
    gapIn: 0.25,
    boxPaddingIn: 0.25,
    bulletIndentIn: 0.35,
    cornerRadiusIn: 0.08,
  },
  codePalette: {
    background: "#1E1B4B",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C084FC",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#F9A8D4",
    operator: "#CBD5E1",
    punctuation: "#94A3B8",
  },
};

describe("mermaid helpers", () => {
  it("strips HTML tags, normalizes <br/>, and unescapes entities linearly", () => {
    expect(stripHtmlAndNormalizeBreaks('"<b>سلام</b><br/>خط &amp; دوم"')).toBe("سلام\nخط & دوم");
    expect(stripHtmlAndNormalizeBreaks("یک<br>دو<br />سه")).toBe("یک\nدو\nسه");
    expect(stripHtmlAndNormalizeBreaks("&lt;x&gt; &quot;q&quot; &#39;a&#39;")).toBe(
      "<x> \"q\" 'a'",
    );
    expect(stripHtmlAndNormalizeBreaks("unclosed <tag")).toBe("unclosed <tag");
    expect(stripHtmlAndNormalizeBreaks("گروه <<یک>>")).toBe("گروه <<یک>>");
    expect(stripHtmlAndNormalizeBreaks("a < b > c")).toBe("a < b > c");
  });

  it("strips click directives while preserving line count", () => {
    const src = 'flowchart TD\n  A["شروع"]\n  click A "https://example.com"\n  A --> B';
    const cleaned = sanitizeMermaidSource(src);
    expect(cleaned.split("\n")).toHaveLength(src.split("\n").length);
    expect(cleaned).not.toContain("https://example.com");
    expect(cleaned).toContain("A --> B");
  });

  it("detects unsupported diagram keyword skipping comments and frontmatter", () => {
    const src = "---\ntitle: test\n---\n%% comment\n\nstateDiagram-v2\n  [*] --> Idle";
    expect(detectUnsupportedDiagramType(src)).toEqual({
      token: "stateDiagram-v2",
      lineOffset: 5,
    });
    expect(detectUnsupportedDiagramType("%% only comment\n")).toBeNull();
  });
});

describe("parseMermaidBlock via parseDeck", () => {
  it("parses fenced ```mermaid flowchart TD with diamond, ellipse, edge labels, and strokes", () => {
    const md = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "## فلوچارت تصمیم",
      "",
      "```mermaid",
      "flowchart TD",
      '    A["شروع پردازش"] --> B{"آیا داده معتبر است؟"}',
      '    B -->|"بله Yes"| C("ذخیره در DB")',
      '    B -.->|"خیر No"| D["خطا"]',
      '    C ==> E(("پایان"))',
      "    D <--> E",
      '    click A "https://evil.example"',
      "```",
    ].join("\n");

    const parsed = parseDeck(md, { file: "lecture.md" });
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const diagram = parsed.slides[0]?.elements.find((e) => e.kind === "diagram");
    expect(diagram?.kind).toBe("diagram");
    if (diagram?.kind !== "diagram") return;

    expect(diagram.diagramType).toBe("flowchart");
    expect(diagram.nodes?.map((n) => n.shape)).toEqual(
      expect.arrayContaining(["rect", "diamond", "roundRect", "ellipse"]),
    );
    expect(diagram.edges?.some((e) => e.stroke === "dotted")).toBe(true);
    expect(diagram.edges?.some((e) => e.stroke === "thick")).toBe(true);
    expect(diagram.edges?.some((e) => e.label === "بله Yes")).toBe(true);
    expect(JSON.stringify(diagram)).not.toContain("evil.example");

    const ir = layoutDeck(parsed, { theme: LIGHT_THEME });
    expect(validateDeckIR(ir).ok).toBe(true);
  });

  it("parses ::: mermaid flowchart RL with subgraph", () => {
    const md = [
      "## خط لوله",
      "",
      "::: mermaid",
      "flowchart RL",
      '    subgraph S["خط لوله"]',
      "        direction RL",
      '        IF["واکشی"] --> EX["اجرا"]',
      "    end",
      '    EX --> MEM{"دسترسی حافظه؟"}',
      ":::",
    ].join("\n");

    const parsed = parseDeck(md, { file: "pipe.md" });
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const diagram = parsed.slides[0]?.elements.find((e) => e.kind === "diagram");
    expect(diagram?.kind).toBe("diagram");
    if (diagram?.kind !== "diagram") return;
    expect(diagram.flowchartDirection).toBe("RL");
    expect(diagram.groups).toHaveLength(1);
    expect(diagram.groups?.[0]?.label).toBe("خط لوله");
  });

  it("parses ::: diagram sequenceDiagram with note, dotted reply, and self-message", () => {
    const md = [
      "## توالی درخواست",
      "",
      "::: diagram",
      "sequenceDiagram",
      "    participant C as کلاینت",
      "    participant S as سرور API",
      "    C->>S: ورود",
      "    S->>S: بررسی داخلی",
      "    Note over C,S: نشست فعال",
      "    S-->>C: توکن",
      ":::",
    ].join("\n");

    const parsed = parseDeck(md, { file: "seq.md" });
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const diagram = parsed.slides[0]?.elements.find((e) => e.kind === "diagram");
    expect(diagram?.kind).toBe("diagram");
    if (diagram?.kind !== "diagram") return;
    expect(diagram.diagramType).toBe("sequence");
    expect(diagram.participants).toHaveLength(2);
    expect(diagram.notes).toHaveLength(1);
    expect(diagram.messages?.some((m) => m.dotted)).toBe(true);
    expect(
      diagram.messages?.some((m) => m.selfRight !== undefined && m.selfBottom !== undefined),
    ).toBe(true);

    const ir = layoutDeck(parsed, { theme: LIGHT_THEME });
    expect(validateDeckIR(ir).ok).toBe(true);
  });

  it("emits NEG-MERMAID-001 with file:line and deferred hint for stateDiagram-v2", () => {
    const md = ["## حالت", "", "::: mermaid", "stateDiagram-v2", "    [*] --> Idle", ":::"].join(
      "\n",
    );

    const parsed = parseDeck(md, { file: "state.md" });
    const err = parsed.diagnostics.find((d) => d.code === "NEG-MERMAID-001");
    expect(err).toBeDefined();
    expect(err?.severity).toBe("error");
    expect(err?.location.file).toBe("state.md");
    expect(err?.location.line).toBe(4);
    expect(err?.message).toContain("state.md:4:1");
    expect(err?.message).toContain("deferred");
  });

  it("emits NEG-MERMAID-001 with file:line for unsupported gantt and empty blocks", () => {
    const md = [
      "## گانت",
      "",
      "```mermaid",
      "gantt",
      "    title Plan",
      "```",
      "",
      "---",
      "",
      "## خالی",
      "",
      "::: mermaid",
      ":::",
    ].join("\n");

    const parsed = parseDeck(md, { file: "bad.md" });
    const errs = parsed.diagnostics.filter((d) => d.code === "NEG-MERMAID-001");
    expect(errs).toHaveLength(2);
    expect(errs[0]?.message).toContain("bad.md:4:1");
    expect(errs[0]?.message).toContain("gantt");
    expect(errs[1]?.message).toContain("Empty Mermaid");
  });

  it("emits NEG-MERMAID-001 for flowchart/sequence syntax errors", () => {
    const md = [
      "## خطای نحو",
      "",
      "```mermaid",
      "flowchart TD",
      "    A -->",
      "```",
      "",
      "---",
      "",
      "```mermaid",
      "sequenceDiagram",
      "    A >>> B",
      "```",
      "",
      "---",
      "",
      "```mermaid",
      "sequenceDiagram",
      "    Note over A",
      "```",
    ].join("\n");

    const parsed = parseDeck(md, { file: "syntax.md" });
    const errs = parsed.diagnostics.filter((d) => d.code === "NEG-MERMAID-001");
    expect(errs.length).toBeGreaterThanOrEqual(2);
    expect(errs[0]?.location.file).toBe("syntax.md");
  });

  it("supports all flowchart edge types and sequence arrows with animations", () => {
    const md = [
      "---",
      "lang: en",
      "dir: ltr",
      "---",
      "```mermaid {anim=fade click}",
      "flowchart TD",
      "    A[One] o--o B[Two]",
      "    B x--x C[Three]",
      "    C -.-> D[Four]",
      "    D ==> E[Five]",
      "    E <--> F[Six]",
      "    F --- G[Seven]",
      "```",
    ].join("\n");
    const parsed = parseDeck(md, { file: "edges.md" });
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const diag = parsed.slides[0]?.elements.find((e) => e.kind === "diagram");
    expect(diag?.kind).toBe("diagram");
    if (diag?.kind === "diagram") {
      expect(diag.animation?.effect).toBe("fade");
      expect(diag.edges?.some((e) => e.arrowStart)).toBe(true);
    }
  });

  it("supports graph TB, LR, BT, unlabeled edges, and LTR sequence diagrams without file name", () => {
    const md = [
      "---",
      "lang: en",
      "dir: ltr",
      "---",
      "```mermaid",
      "graph TB",
      "    A[Start] --> B[End]",
      "```",
      "",
      "---",
      "",
      "```mermaid",
      "flowchart LR",
      "    X[Input] --- Y[Output]",
      "```",
      "",
      "---",
      "",
      "```mermaid",
      "flowchart BT",
      "    P[Leaf] --> Q[Root]",
      "```",
      "",
      "---",
      "",
      "```mermaid",
      "sequenceDiagram",
      "    A->>B:",
      "```",
    ].join("\n");

    const parsed = parseDeck(md);
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const dirs = parsed.slides.slice(0, 3).map((s) => {
      const d = s.elements.find((e) => e.kind === "diagram");
      return d?.kind === "diagram" ? d.flowchartDirection : undefined;
    });
    expect(dirs).toEqual(["TB", "LR", "BT"]);
    const seq = parsed.slides[3]?.elements.find((e) => e.kind === "diagram");
    expect(seq?.kind).toBe("diagram");
    if (seq?.kind === "diagram") {
      expect(seq.diagramType).toBe("sequence");
      expect(seq.messages?.[0]?.label).toBeUndefined();
    }
  });
});
