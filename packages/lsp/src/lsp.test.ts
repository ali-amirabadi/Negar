import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { diagnoseDocument, getCodeActions, getCompletions } from "./index.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("@negar/lsp", () => {
  it("reports live parse, typo, overflow, math, and Arabic Yeh/Kaf diagnostics without touching code/math/URLs", () => {
    const md = `---
title: كلاس
theme: negar-light
---

## اسلايد با كد

سلام كلاس و يادداشت \`كتاب\` و [مستند](https://example.com/ك)

- نکته اول {anmi=fade clik}

$$
\\frac{1
$$
`;
    const uri = "file:///deck/lesson.md";
    const diags = diagnoseDocument(md, uri);
    const codes = diags.map((d) => d.code);
    expect(codes).toContain("NEG-LINT-001");
    expect(codes).toContain("NEG-PARSE-005");
    expect(codes).toContain("NEG-MATH-001");
    // Ensure inline code and URL Arabic chars were NOT flagged on line 7.
    const line7Lint = diags.filter((d) => d.code === "NEG-LINT-001" && d.range.start.line === 7);
    expect(line7Lint).toHaveLength(2); // only `ك` in `كلاس` and `ي` in `يادداشت`
  });

  it("provides completions for frontmatter, attributes, directives, and sandboxed @include paths", () => {
    const root = mkdtempSync(join(tmpdir(), "negar-lsp-"));
    tempDirs.push(root);
    writeFileSync(join(root, "intro.md"), "## Intro\n", "utf8");
    writeFileSync(join(root, "notes.txt"), "ignore\n", "utf8");

    const fmDoc = "---\ntheme: \n---";
    const themeItems = getCompletions(fmDoc, { line: 1, character: 7 });
    expect(themeItems.map((i) => i.label)).toContain("negar-light");
    expect(themeItems.map((i) => i.label)).toContain("negar-dark");

    const digitsItems = getCompletions("---\ndigits: \n---", { line: 1, character: 8 });
    expect(digitsItems.map((i) => i.label)).toEqual(["persian", "latin", "auto"]);

    const attrKeyItems = getCompletions("- نکته {", { line: 0, character: 8 });
    expect(attrKeyItems.map((i) => i.label)).toContain("anim");
    expect(attrKeyItems.map((i) => i.label)).toContain("click");
    expect(attrKeyItems.map((i) => i.label)).toContain(".title-slide");

    const animValItems = getCompletions("- نکته {anim=", { line: 0, character: 13 });
    expect(animValItems.map((i) => i.label)).toContain("fade-up");
    expect(animValItems.map((i) => i.label)).toContain("fly-left");

    const dirItems = getCompletions("::: ", { line: 0, character: 4 });
    expect(dirItems.map((i) => i.label)).toContain("::: columns 50/50");
    expect(dirItems.map((i) => i.label)).toContain("::: comparison");
    expect(dirItems.map((i) => i.label)).toContain("::: timeline");
    expect(dirItems.map((i) => i.label)).toContain("::: notes");

    const includeItems = getCompletions(
      '@include "./',
      { line: 0, character: 12 },
      { rootDir: root },
    );
    expect(includeItems.map((i) => i.label)).toEqual(["./intro.md"]);
    expect(includeItems.map((i) => i.label)).not.toContain("./notes.txt");

    // Plain prose line returns empty completions.
    expect(getCompletions("متن معمولی", { line: 0, character: 5 })).toEqual([]);
  });

  it("generates quick fixes for Arabic Yeh/Kaf and misspelled attribute typos", () => {
    const md = `## كلاس

- مورد {anmi=fade clik}
`;
    const uri = pathToFileURL(join(tmpdir(), "fix.md")).href;
    const diags = diagnoseDocument(md, uri);
    const actions = getCodeActions(md, uri, diags);

    const charFix = actions.find((a) => a.title.includes("Replace Arabic 'ك'"));
    expect(charFix?.edit?.changes?.[uri]?.[0]?.newText).toBe("ک");

    const typoFix = actions.find((a) => a.title.includes("Fix attribute typo"));
    expect(typoFix?.edit?.changes?.[uri]?.[0]?.newText).toBe("anim=fade click");

    const fixAll = actions.find((a) => a.title.includes("Fix all"));
    expect(fixAll?.edit?.changes?.[uri]?.[0]?.newText).toContain("## کلاس");

    // Non-matching diagnostic codes and missing brace lines produce no spurious typo fix.
    expect(
      getCodeActions("plain text", "untitled.md", [
        {
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
          code: "NEG-PARSE-005",
          message: "Some warning without arrow",
        },
      ]),
    ).toEqual([]);
  });

  it("covers inline math checks across heading/text/list/table, frontmatter/attr completions, and non-file URIs", () => {
    const root = mkdtempSync(join(tmpdir(), "negar-lsp-sub-"));
    tempDirs.push(root);
    const subDir = join(root, "sub");
    const hiddenDir = join(root, ".git");
    mkdirSync(subDir, { recursive: true });
    mkdirSync(hiddenDir, { recursive: true });
    writeFileSync(join(subDir, "part.md"), "## Part\n", "utf8");
    writeFileSync(join(hiddenDir, "secret.md"), "skip\n", "utf8");

    const mdWithAllMath = `## تیتر $\\frac{1$

متن $\\frac{2$

- مورد $\\frac{3$

| سر | مقدار |
| --- | --- |
| الف | $\\frac{4$ |
`;
    const diags = diagnoseDocument(mdWithAllMath, "mem.md", {
      rootDir: root,
      themeId: "negar-dark",
    });
    expect(diags.filter((d) => d.code === "NEG-MATH-001").length).toBeGreaterThanOrEqual(4);

    // Frontmatter completions (keys, lang, aspectRatio, transition, fallback inside quotes).
    expect(getCompletions("---\n\n---", { line: 1, character: 0 }).map((i) => i.label)).toContain(
      "title",
    );
    expect(
      getCompletions("---\nlang: \n---", { line: 1, character: 6 }).map((i) => i.label),
    ).toEqual(["fa", "en"]);
    expect(
      getCompletions("---\naspectRatio: \n---", { line: 1, character: 13 }).map((i) => i.label),
    ).toEqual(['"16:9"', '"4:3"']);
    expect(
      getCompletions("---\ntransition: \n---", { line: 1, character: 12 }).map((i) => i.label),
    ).toContain("fade");
    expect(getCompletions("---\nfoo: bar\n---", { line: 1, character: 8 })).toEqual([]);
    // Unclosed frontmatter.
    expect(getCompletions("---\ntheme: ", { line: 1, character: 7 }).map((i) => i.label)).toContain(
      "negar-light",
    );

    // Attribute value completions for dir, layout, transition.
    expect(getCompletions("x {dir=", { line: 0, character: 7 }).map((i) => i.label)).toEqual([
      "rtl",
      "ltr",
      "auto",
    ]);

    // P2-2: date: jalali and {{...}} template variable completions.
    expect(
      getCompletions("---\ndate: \n---", { line: 1, character: 6 }).map((i) => i.label),
    ).toEqual(["jalali"]);
    const varItems = getCompletions("اسلاید {{", { line: 0, character: 9 });
    expect(varItems.map((i) => i.label)).toContain("{{slide}}");
    expect(varItems.map((i) => i.label)).toContain("{{total}}");
    expect(varItems.find((i) => i.label === "{{slide}}")?.insertText).toBe("slide}}");
    const varClosed = getCompletions("اسلاید {{}}", { line: 0, character: 9 });
    expect(varClosed.find((i) => i.label === "{{slide}}")?.insertText).toBe("slide");
    expect(
      getCompletions("---\nprogressBar: \n---", { line: 1, character: 13 }).map((i) => i.label),
    ).toEqual(["true", "false"]);
    writeFileSync(join(root, "fake-logo.png"), "png", "utf8");
    expect(
      getCompletions('---\nlogo: "./\n---', { line: 1, character: 9 }, { rootDir: root }).map(
        (i) => i.label,
      ),
    ).toEqual(["./fake-logo.png"]);
    expect(getCompletions("x {", { line: 0, character: 3 }).map((i) => i.label)).toContain(
      "no-chrome",
    );
    expect(getCompletions("x {", { line: 0, character: 3 }).map((i) => i.label)).toContain(
      "chrome",
    );
    const layoutItems = getCompletions("x {layout=", { line: 0, character: 10 }).map(
      (i) => i.label,
    );
    expect(layoutItems).toContain("two-column");
    expect(layoutItems).toContain("comparison");
    expect(layoutItems).toContain("full-bleed");
    expect(layoutItems).toContain("quote");
    expect(layoutItems).toContain("timeline");
    expect(layoutItems).toContain("toc");
    expect(
      getCompletions("x {transition=", { line: 0, character: 14 }).map((i) => i.label),
    ).toContain("wipe-left");

    // Nested @include listing skips hidden directories.
    const inc = getCompletions('@include "./', { line: 0, character: 12 }, { rootDir: root });
    expect(inc.map((i) => i.label)).toEqual(["./sub/part.md"]);

    // Non-file invalid file:// URI falls back gracefully.
    expect(diagnoseDocument("# Ok\n", "file://not-a-valid-path")).toEqual([]);
    expect(
      getCodeActions("x {anmi=fade}", "file:///a.md", [
        {
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 13 } },
          code: "NEG-PARSE-005",
          message: "Did you mean 'anmi' -> 'anim'?",
        },
      ])[0]?.edit?.changes?.["file:///a.md"]?.[0]?.newText,
    ).toBe("anim=fade");
    expect(
      getCodeActions("line without brace", "file:///a.md", [
        {
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
          code: "NEG-PARSE-005",
          message: "Did you mean 'anmi' -> 'anim'?",
        },
      ]),
    ).toEqual([]);
  });

  it("reports NEG-LINT-002 ZWNJ warnings and offers Insert ZWNJ quick fix", () => {
    const md = "## نکته ها\n\nاین مثال می گوید اسلاید ها ساده تر است.\n";
    const uri = "file:///deck/zwnj.md";
    const diags = diagnoseDocument(md, uri);
    const zwnjDiags = diags.filter((d) => d.code === "NEG-LINT-002");
    expect(zwnjDiags.length).toBeGreaterThanOrEqual(4);

    const actions = getCodeActions(md, uri, zwnjDiags);
    expect(actions.length).toBe(zwnjDiags.length);
    const firstFix = actions.find((a) => a.title === "Insert ZWNJ (half-space)");
    expect(firstFix?.edit?.changes?.[uri]?.[0]?.newText).toBe("\u200C");
    const joinFix = actions.find((a) => a.title === "Remove stray space");
    expect(joinFix?.edit?.changes?.[uri]?.[0]?.newText).toBe("");
  });

  it("completes morph transition, morph attribute, and Stage 3 directive snippets", () => {
    expect(
      getCompletions("x {transition=", { line: 0, character: 14 }).map((i) => i.label),
    ).toContain("morph");
    expect(getCompletions("x {", { line: 0, character: 3 }).map((i) => i.label)).toContain("morph");
    const directives = getCompletions(":::", { line: 0, character: 3 }).map((i) => i.label);
    expect(directives).toContain("::: memory");
    expect(directives).toContain("::: algorithm mergesort");
    expect(directives).toContain("::: algorithm bfs");
  });

  it("reports NEG-THEME-001 for invalid custom themes inside deck root", () => {
    const root = mkdtempSync(join(tmpdir(), "negar-lsp-theme-"));
    try {
      writeFileSync(join(root, "bad.yaml"), "extends: negar-light\nid: BAD\n", "utf8");
      const diags = diagnoseDocument(
        "---\ntheme: ./bad.yaml\n---\n# Hi\n",
        `file:///${root.replaceAll("\\", "/")}/deck.md`,
        { rootDir: root },
      );
      expect(diags.some((d) => d.code === "NEG-THEME-001")).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
