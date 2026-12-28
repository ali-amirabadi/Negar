import { describe, expect, it } from "vitest";
import { buildCodeLines, parseDeck, stripTrailingAttrs } from "../index.ts";

describe("language-aware code comment detection", () => {
  it("does not treat -- as comment in Java or C (i--, --i) and ignores #include in C", () => {
    const javaLines = buildCodeLines("i--;\n--i;\nint x = 1; // شمارنده", "java");
    expect(javaLines[0]?.comment).toBeUndefined();
    expect(javaLines[1]?.comment).toBeUndefined();
    expect(javaLines[2]?.comment?.text).toBe("شمارنده");

    const cLines = buildCodeLines("#include <stdio.h>\nint i = 0; i--; --i; // مقداردهی", "c");
    expect(cLines[0]?.comment).toBeUndefined();
    expect(cLines[1]?.comment?.text).toBe("مقداردهی");
  });

  it("does not treat Python floor division // as a comment", () => {
    const lines = buildCodeLines("q = a // b\nq2 = a // b # تقسیم صحیح", "py");
    expect(lines[0]?.comment).toBeUndefined();
    expect(lines[1]?.comment?.text).toBe("تقسیم صحیح");
  });

  it("handles SQL -- line comments, strings containing --, and /* */ block comments", () => {
    const lines = buildCodeLines(
      "SELECT 'a -- b' FROM t; -- واکشی\nSELECT /* یادداشت */ 1;",
      "sql",
    );
    expect(lines[0]?.comment?.text).toBe("واکشی");
    expect(lines[0]?.raw.slice(lines[0].comment?.startCharIndex ?? 0)).toBe("واکشی");
    // Mid-line block comment is marked as block token and not split into a trailing comment box.
    expect(lines[1]?.comment).toBeUndefined();
    expect(lines[1]?.tokens.some((t) => t.commentKind === "block")).toBe(true);
  });

  // biome-ignore lint/suspicious/noTemplateCurlyInString: intentional bash syntax test fixture
  it("handles shell # comments while ignoring ${#x}, $# and # inside words or quotes", () => {
    const lines = buildCodeLines(
      // biome-ignore lint/suspicious/noTemplateCurlyInString: intentional bash syntax test fixture
      'echo "${#x}"\necho ${#arr[@]}\necho $# foo#bar # توضیح شل',
      "bash",
    );
    expect(lines[0]?.comment).toBeUndefined();
    expect(lines[1]?.comment).toBeUndefined();
    expect(lines[2]?.comment?.text).toBe("توضیح شل");
  });

  it("tracks multi-line block comments across lines without splitting trailing boxes", () => {
    const lines = buildCodeLines(
      "/* start\n * middle // not line comment\n */ int x = 1; // واقعی",
      "ts",
    );
    expect(lines[0]?.comment).toBeUndefined();
    expect(lines[0]?.tokens.every((t) => t.commentKind === "block")).toBe(true);
    expect(lines[1]?.comment).toBeUndefined();
    expect(lines[1]?.tokens.every((t) => t.commentKind === "block")).toBe(true);
    expect(lines[2]?.comment?.text).toBe("واقعی");
    expect(lines[2]?.tokens.some((t) => t.commentKind === "block")).toBe(true);
  });

  it("tracks multi-line strings (JS template literals and Python triple-quoted strings)", () => {
    const jsLines = buildCodeLines(
      "const s = `line 1\n// not a comment\n`; const k = 1; // واقعی",
      "js",
    );
    expect(jsLines[0]?.comment).toBeUndefined();
    expect(jsLines[1]?.comment).toBeUndefined();
    expect(jsLines[2]?.comment?.text).toBe("واقعی");

    const pyLines = buildCodeLines('msg = """hello\n# not a comment\n""" # توضیح پایتون', "python");
    expect(pyLines[0]?.comment).toBeUndefined();
    expect(pyLines[1]?.comment).toBeUndefined();
    expect(pyLines[2]?.comment?.text).toBe("توضیح پایتون");
  });

  it("never extracts comments for unknown or empty fence languages", () => {
    const unknown = buildCodeLines("a // b # c -- d", "unknownlang");
    expect(unknown[0]?.comment).toBeUndefined();
    const empty = buildCodeLines("a // b # c -- d", "");
    expect(empty[0]?.comment).toBeUndefined();
    const txt = buildCodeLines("a // b # c -- d", "plaintext");
    expect(txt[0]?.comment).toBeUndefined();
  });
});

describe("safe brace handling and misspelled attribute warnings", () => {
  it("keeps non-attribute braces like {1, 2, 3}, inline code, and math formulas untouched", () => {
    const md = `مجموعه اعداد {1, 2, 3}

مثال کدی \`{anim=fade}\`

فرمول $S = \\{1, 2, 3\\}$ و نمایش $$A = \\{x, y\\}$$
`;
    const deck = parseDeck(md, { file: "braces.md" });
    expect(deck.diagnostics).toEqual([]);
    const texts = deck.slides[0]?.elements.map((e) =>
      e.kind === "text" ? e.paragraphs[0]?.spans.map((s) => s.text).join("") : "",
    );
    expect(texts?.[0]).toBe("مجموعه اعداد {1, 2, 3}");
    expect(texts?.[1]).toContain("{anim=fade}");
    // With Phase 2 remark-math, math spans preserve raw LaTeX braces (`\{`, `\}`) untouched.
    const mathSlideEl = deck.slides[0]?.elements[2];
    const mathSpans =
      mathSlideEl?.kind === "text"
        ? (mathSlideEl.paragraphs[0]?.spans.filter((s) => s.style?.math) ?? [])
        : [];
    expect(mathSpans.map((s) => s.text)).toEqual(["S = \\{1, 2, 3\\}", "A = \\{x, y\\}"]);

    // Direct stripTrailingAttrs check on math formula ending in `}$` or `}$}`
    expect(stripTrailingAttrs("Set $A = \\{1, 2\\}$").rawAttrs).toBeNull();
    expect(stripTrailingAttrs("Set {1, 2, 3}").rawAttrs).toBeNull();
  });

  it("warns on misspelled attribute-like braces while preserving text", () => {
    const md = `- مورد اول {anmi=fade click}
- مورد دوم {transtion=fade}
- مورد سوم {clik}`;
    const deck = parseDeck(md, { file: "typo.md" });
    expect(
      deck.diagnostics.every((d) => d.code === "NEG-PARSE-005" && d.severity === "warning"),
    ).toBe(true);
    expect(deck.diagnostics).toHaveLength(3);
  });
});

describe("sorted diagnostics and animation `from` origin semantics", () => {
  it("sorts diagnostics deterministically by file, line, and column", () => {
    const md = `---
lang: fr
---

[bad](javascript:alert(1))

::: notes
unclosed`;
    const deck = parseDeck(md, { file: "order.md" });
    const lines = deck.diagnostics.map((d) => d.location.line);
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
    expect(lines[0]).toBe(2);
    expect(lines[1]).toBe(5);
    expect(lines[2]).toBe(7);
  });

  it("maps motion presets to entry origin via `from` instead of `direction`", () => {
    const md = `- بالا آمدن {anim=fade-up click}
- حرکت به چپ {anim=fly-left after=0.2s}`;
    const deck = parseDeck(md, { file: "anim.md" });
    expect(deck.diagnostics).toEqual([]);
    const [first, second] = deck.slides[0]?.animations ?? [];
    expect(first).toMatchObject({ effect: "fade", from: "bottom", trigger: "click" });
    expect(second).toMatchObject({ effect: "fly", from: "right", trigger: "after", delayMs: 200 });
    expect("direction" in (first ?? {})).toBe(false);
    expect("direction" in (second ?? {})).toBe(false);

    const withDelay = parseDeck("- تست تأخیر {anim=fade with delay=0.2s duration=0.5s}");
    expect(withDelay.diagnostics).toEqual([]);
    expect(withDelay.slides[0]?.animations[0]).toMatchObject({
      effect: "fade",
      trigger: "with",
      delayMs: 200,
      durationMs: 500,
    });
  });

  it("preserves non-HTML generic type params like std::vector<int> while blocking HTML tags", () => {
    const deck = parseDeck("ساختار std::vector<int> و <span>x</span> و <script>alert(1)</script>", {
      file: "generics.md",
    });
    const el = deck.slides[0]?.elements[0];
    expect(el?.kind).toBe("text");
    if (el?.kind === "text") {
      expect(el.paragraphs[0]?.spans.map((s) => s.text).join("")).toContain("std::vector<int>");
    }
    expect(deck.diagnostics.every((d) => d.code === "NEG-PARSE-008")).toBe(true);
    expect(deck.diagnostics.length).toBeGreaterThanOrEqual(2);
  });
});
