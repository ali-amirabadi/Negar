import { describe, expect, it } from "vitest";
import {
  type IncludeResolver,
  isSafeCanonicalPath,
  parseAttrs,
  parseDeck,
  sanitizeHref,
  stripTrailingAttrs,
  validateRelativePath,
} from "../index.ts";
import { maskCurrencyDollars } from "./parse-deck.ts";
import { mapMdastLocation, matchFenceOpen } from "./source-lines.ts";

function makeMemoryResolver(
  files: Record<string, string>,
  overrides?: {
    resolveCanonical?: (specifier: string, fromFile: string) => string | null;
  },
): IncludeResolver {
  return {
    resolveCanonical(specifier, fromFile) {
      if (overrides?.resolveCanonical) {
        return overrides.resolveCanonical(specifier, fromFile);
      }
      const checked = validateRelativePath(specifier, fromFile);
      return checked.ok ? checked.normalized : null;
    },
    readText(canonicalPath) {
      return files[canonicalPath] ?? null;
    },
  };
}

describe("frontmatter and slide splitting", () => {
  it("parses a realistic Persian course deck with frontmatter, animations, columns, notes, code, and table", () => {
    const md = `---
title: مرتب‌سازی ادغامی
author: علی
lang: fa
digits: persian
theme: negar-light
transition: fade
aspectRatio: "16:9"
---

# مرتب‌سازی ادغامی {.title-slide}

فصل ۳ — ساختمان داده و الگوریتم‌ها

---

## ایده‌ی اصلی {transition=push-left}

- تقسیم آرایه به دو نیمه {anim=fade-up click}
- مرتب‌سازی بازگشتی با هزینه O(n log n) {anim=fly-left after=0.3s}
- ادغام دو نیمه {anim=appear with duration=200ms}

::: notes
اینجا مثال کارت‌های بازی را توضیح بده.
:::

---

::: columns 60/40
\`\`\`java {highlight="1,4"}
int mid = (lo + hi) / 2; // محاسبه‌ی میانه
sort(a, lo, mid);
sort(a, mid + 1, hi);
merge(a, lo, mid, hi); // ادغام با هزینه O(n)
\`\`\`
+++
| روش | زمان |
|---|---|
| ادغامی | O(n log n) |
| درجی | O(n^2) |
:::
`;

    const deck = parseDeck(md, { file: "mergesort.md" });
    expect(deck.diagnostics).toEqual([]);
    expect(deck.metadata).toEqual({
      title: "مرتب‌سازی ادغامی",
      author: "علی",
      lang: "fa",
      dir: "rtl",
      digits: "persian",
      theme: "negar-light",
      aspectRatio: "16:9",
      transition: { type: "fade", durationMs: 400 },
    });

    expect(deck.slides).toHaveLength(3);
    expect(deck.slides[0]?.layout).toBe("title");
    expect(deck.slides[0]?.location).toMatchObject({ line: 11, file: "mergesort.md" });

    const slide2 = deck.slides[1];
    expect(slide2?.layout).toBe("content");
    expect(slide2?.transition).toEqual({ type: "push", direction: "left", durationMs: 400 });
    expect(slide2?.notes).toBe("اینجا مثال کارت‌های بازی را توضیح بده.");
    expect(slide2?.animations).toHaveLength(3);
    expect(slide2?.animations[0]).toMatchObject({
      effect: "fade",
      from: "bottom",
      trigger: "click",
      order: 0,
    });
    expect(slide2?.animations[1]).toMatchObject({
      effect: "fly",
      from: "right",
      trigger: "after",
      delayMs: 300,
      order: 1,
    });
    expect(slide2?.animations[2]).toMatchObject({
      effect: "appear",
      trigger: "with",
      durationMs: 200,
      order: 2,
    });

    const slide3 = deck.slides[2];
    expect(slide3?.layout).toBe("two-column");
    expect(slide3?.columnRatios).toEqual([60, 40]);
    expect(slide3?.columnElements).toHaveLength(2);
    const codeEl = slide3?.columnElements?.[0]?.[0];
    expect(codeEl?.kind).toBe("code");
    if (codeEl?.kind === "code") {
      expect(codeEl.dir).toBe("ltr");
      expect(codeEl.language).toBe("java");
      expect(codeEl.highlightLines).toEqual([1, 4]);
      expect(codeEl.location.line).toBe(30);
      expect(codeEl.lines[0]?.comment).toEqual({
        prefix: "// ",
        text: "محاسبه‌ی میانه",
        hasPersian: true,
        startCharIndex: 28,
      });
      expect(codeEl.lines[3]?.comment?.hasPersian).toBe(true);
    }
    const tableEl = slide3?.columnElements?.[1]?.[0];
    expect(tableEl?.kind).toBe("table");
  });

  it("solves the Setext heading trap and ignores --- inside code fences", () => {
    const md = `Title line
---
\`\`\`yaml
---
key: value
---
\`\`\`
---
End slide`;

    const deck = parseDeck(md, { file: "setext.md" });
    expect(deck.diagnostics).toEqual([]);
    expect(deck.slides).toHaveLength(3);
    expect(deck.slides[0]?.elements[0]?.kind).toBe("text");
    expect(deck.slides[0]?.location.line).toBe(1);
    expect(deck.slides[1]?.layout).toBe("code");
    expect(deck.slides[1]?.elements[0]?.kind).toBe("code");
    if (deck.slides[1]?.elements[0]?.kind === "code") {
      expect(deck.slides[1].elements[0].code).toContain("---\nkey: value\n---");
    }
    expect(deck.slides[2]?.location.line).toBe(9);
  });

  it("handles CRLF inputs and reports invalid/unclosed frontmatter with original line numbers", () => {
    const badYaml = "---\r\ntitle: [unclosed\r\nlang: fr\r\n---\r\n# Hi\r\n";
    const res1 = parseDeck(badYaml, { file: "bad.md" });
    expect(res1.diagnostics.some((d) => d.code === "NEG-PARSE-001" && d.location.line === 2)).toBe(
      true,
    );

    const badFields = `---
lang: de
dir: sideways
digits: roman
aspectRatio: "21:9"
transition: explode
theme: ""
author: [a, b]
---
# Slide`;
    const res2 = parseDeck(badFields, { file: "fields.md" });
    const codes = res2.diagnostics.map((d) => d.code);
    expect(codes.filter((c) => c === "NEG-PARSE-002")).toHaveLength(7);

    const unclosed = "---\ntitle: Oops\nauthor: Ali\n";
    const res3 = parseDeck(unclosed, { file: "unclosed.md" });
    expect(res3.diagnostics[0]?.code).toBe("NEG-PARSE-001");
    expect(res3.diagnostics[0]?.location.line).toBe(1);

    const nonMapping = "---\n- item1\n- item2\n---\n# Slide";
    const res4 = parseDeck(nonMapping, { file: "seq.md" });
    expect(res4.diagnostics[0]?.code).toBe("NEG-PARSE-001");

    const objTransition = parseDeck(
      "---\ntransition: { type: wipe, durationMs: 600, direction: up }\n---\n# Slide",
    );
    expect(objTransition.diagnostics).toEqual([]);
    expect(objTransition.metadata.transition).toEqual({
      type: "wipe",
      durationMs: 600,
      direction: "up",
    });
  });

  it("reports unclosed code fences, stray :::/+++, unclosed directives, and bad column ratios", () => {
    const md = `+++
:::
::: columns 60/zero
left
:::
::: algorithm mergesort
input: [1, 2]
:::
::: unknown
hi
:::
::: notes
missing close`;

    const deck = parseDeck(md, { file: "blocks.md" });
    expect(deck.diagnostics.map((d) => d.code)).toEqual([
      "NEG-PARSE-004",
      "NEG-PARSE-004",
      "NEG-PARSE-006",
      "NEG-PARSE-007",
      "NEG-PARSE-007",
      "NEG-PARSE-004",
    ]);
    expect(deck.diagnostics[0]?.location.line).toBe(1);
    expect(deck.diagnostics[1]?.location.line).toBe(2);
    expect(deck.diagnostics[2]?.location.line).toBe(3);
    expect(deck.diagnostics[5]?.location.line).toBe(12);

    const unclosedFence = "# Hello\n```ts\nconst x = 1;\n";
    const fenceDeck = parseDeck(unclosedFence, { file: "fence.md" });
    expect(fenceDeck.diagnostics[0]?.code).toBe("NEG-PARSE-003");
    expect(fenceDeck.diagnostics[0]?.location.line).toBe(2);
  });
});

describe("attribute parsing", () => {
  it("ignores braces inside inline code spans and handles quoted values", () => {
    expect(stripTrailingAttrs("Use `{anim=fade}` literally")).toEqual({
      text: "Use `{anim=fade}` literally",
      rawAttrs: null,
      startColumnOffset: 0,
    });
    expect(stripTrailingAttrs("Heading {.title-slide dir=ltr}")).toEqual({
      text: "Heading",
      rawAttrs: ".title-slide dir=ltr",
      startColumnOffset: 8,
    });
    expect(stripTrailingAttrs("no-space{bad}")).toEqual({
      text: "no-space{bad}",
      rawAttrs: null,
      startColumnOffset: 0,
    });

    const parsed = parseAttrs('anim=fade-up after=0.25s highlight="1, 3-4" .lead click', {
      line: 5,
      column: 1,
    });
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.attrs.classes).toEqual(["lead"]);
    expect(parsed.attrs.highlightLines).toEqual([1, 3, 4]);
    expect(parsed.attrs.animation).toEqual({
      effect: "fade",
      trigger: "after",
      delayMs: 250,
      durationMs: 400,
      from: "bottom",
    });

    const bad = parseAttrs(
      'anim=bounce dir=up layout=magic transition=boom after=soon duration=x quote="unclosed',
      {
        line: 7,
        column: 3,
      },
    );
    expect(bad.diagnostics.length).toBeGreaterThanOrEqual(6);
    expect(bad.diagnostics.every((d) => d.code === "NEG-PARSE-005")).toBe(true);

    const presets = [
      "fade",
      "fade-down",
      "fade-left",
      "fade-right",
      "fly",
      "fly-down",
      "fly-right",
    ];
    for (const preset of presets) {
      const res = parseAttrs(`anim=${preset} with duration=300ms`, { line: 1, column: 1 });
      expect(res.diagnostics).toEqual([]);
      expect(res.attrs.animation?.trigger).toBe("with");
      expect(res.attrs.animation?.durationMs).toBe(300);
    }

    const rich = parseAttrs(
      'dir=ltr layout=code transition=fade highlight="2" note=\'a b\' escaped="x\\"y"',
      { line: 1, column: 1 },
    );
    expect(rich.diagnostics).toEqual([]);
    expect(rich.attrs.dir).toBe("ltr");
    expect(rich.attrs.layout).toBe("code");
    expect(rich.attrs.transition).toEqual({ type: "fade", durationMs: 400 });
    expect(rich.attrs.highlightLines).toEqual([2]);
    expect(rich.attrs.entries["note"]).toBe("a b");
    expect(rich.attrs.entries["escaped"]).toBe('x"y');

    const syntaxErrs = parseAttrs('=bad empty= highlight="5-2"', { line: 2, column: 1 });
    expect(syntaxErrs.diagnostics.length).toBeGreaterThanOrEqual(3);
  });

  it("handles nested column edge cases, fenced directives, inline formatting, and layouts", () => {
    const columnsMd = `::: columns
\`\`\`md
::: inner
+++
:::
\`\`\`
+++
right
:::
---
::: columns 60/40
only one
:::
---
::: columns 50/25/25
a
+++
b
:::
---
::: columns 100
a
+++
b
:::`;
    const colDeck = parseDeck(columnsMd, { file: "cols.md" });
    expect(colDeck.slides[0]?.columnRatios).toEqual([50, 50]);
    expect(
      colDeck.diagnostics.filter((d) => d.code === "NEG-PARSE-006").length,
    ).toBeGreaterThanOrEqual(3);

    const richMd = `{transition=wipe dir=ltr}

# Main Heading

**Bold** *italic* ~~del~~ \`code\` [inline](https://example.com) and <span>x</span>

> Quoted text

***

- parent {dir=ltr}
  - child 1
  - child 2

---

![fig](./fig.png)

---

![bad](javascript:alert(1))

---

![bad2](data:image/svg+xml,<svg/>) {anim=fade}

---

| L | C | R |
|:---|:---:|---:|
| 1 | 2 | 3 |

---

\`\`\`ts
// line comment فارسی
const s = "a \\"quote\\" // not comment";
\`\`\`
`;
    const richDeck = parseDeck(richMd, { file: "rich.md" });
    expect(richDeck.slides[0]?.dir).toBe("ltr");
    expect(richDeck.slides[0]?.transition).toEqual({ type: "wipe", durationMs: 400 });
    expect(richDeck.slides[1]?.layout).toBe("image");
    expect(richDeck.slides[4]?.layout).toBe("table");
    expect(richDeck.slides[5]?.layout).toBe("code");
    const codeSlide = richDeck.slides[5]?.elements[0];
    if (codeSlide?.kind === "code") {
      expect(codeSlide.lines[0]?.tokens[0]?.commentKind).toBe("line");
      expect(codeSlide.lines[1]?.comment).toBeUndefined();
    }
    expect(richDeck.diagnostics.filter((d) => d.code === "NEG-PARSE-008").length).toBe(4);

    expect(sanitizeHref("")).toBeNull();
    expect(sanitizeHref("mailto:a@b.com")).toBe("mailto:a@b.com");
    expect(sanitizeHref("#sec")).toBe("#sec");
    expect(sanitizeHref("page.md")).toBe("page.md");
    expect(validateRelativePath("", "deck.md").ok).toBe(false);
    expect(validateRelativePath(".", "deck.md").ok).toBe(false);
    expect(validateRelativePath("dir/C:foo.md", "deck.md").ok).toBe(false);
    expect(parseDeck("   \n\n  ").slides).toHaveLength(0);
    expect(parseDeck("---\n\n---\n# After empty").slides).toHaveLength(1);
  });
});

describe("@include resolution and security", () => {
  it("expands nested includes while preserving originating file and line numbers", () => {
    const resolver = makeMemoryResolver({
      "slides/part.md": "# Part\n\n@include ./nested.md",
      "slides/nested.md": "## Nested\n\n- item",
    });
    const deck = parseDeck("---\ntitle: Main\n---\n\n# Intro\n\n---\n\n@include ./slides/part.md", {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(deck.diagnostics).toEqual([]);
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0]?.location).toMatchObject({ file: "deck.md", line: 5 });
    expect(deck.slides[1]?.elements[0]?.location).toMatchObject({
      file: "slides/part.md",
      line: 1,
    });
    expect(deck.slides[1]?.elements[1]?.location).toMatchObject({
      file: "slides/nested.md",
      line: 1,
    });
  });

  it("ignores @include inside code fences", () => {
    const deck = parseDeck("```md\n@include ../../etc/passwd\n```", { file: "deck.md" });
    expect(deck.diagnostics).toEqual([]);
    expect(deck.slides[0]?.layout).toBe("code");
  });

  it("blocks path traversal, absolute, drive, UNC, URL, null bytes, and symlink escapes", () => {
    expect(validateRelativePath("../secret.md", "deck.md").ok).toBe(false);
    expect(validateRelativePath("..\\secret.md", "deck.md").ok).toBe(false);
    expect(validateRelativePath("/etc/passwd", "deck.md").ok).toBe(false);
    expect(validateRelativePath("C:\\Windows\\win.ini", "deck.md").ok).toBe(false);
    expect(validateRelativePath("\\\\server\\share\\file.md", "deck.md").ok).toBe(false);
    expect(validateRelativePath("file:///etc/passwd", "deck.md").ok).toBe(false);
    expect(validateRelativePath("a\0b.md", "deck.md").ok).toBe(false);
    expect(isSafeCanonicalPath("../escape.md")).toBe(false);
    expect(isSafeCanonicalPath("slides/ok.md")).toBe(true);

    const escapingResolver = makeMemoryResolver(
      { "link.md": "# Oops" },
      { resolveCanonical: () => null },
    );
    const md = `@include
@include ../secret.md
@include /etc/passwd
@include C:\\secret.md
@include //server/share/a.md
@include link.md`;
    const deck = parseDeck(md, { file: "deck.md", includeResolver: escapingResolver });
    expect(deck.diagnostics.map((d) => d.code)).toEqual([
      "NEG-INCLUDE-006",
      "NEG-INCLUDE-001",
      "NEG-INCLUDE-001",
      "NEG-INCLUDE-001",
      "NEG-INCLUDE-001",
      "NEG-INCLUDE-002",
    ]);
  });

  it("detects circular includes, depth overflow, missing resolver, and missing files", () => {
    const cycleResolver = makeMemoryResolver({
      "a.md": "@include ./b.md",
      "b.md": "@include ./a.md",
    });
    const cycleDeck = parseDeck("@include ./a.md", {
      file: "deck.md",
      includeResolver: cycleResolver,
    });
    expect(cycleDeck.diagnostics[0]?.code).toBe("NEG-INCLUDE-003");

    const deepResolver = makeMemoryResolver({
      "d1.md": "@include ./d2.md",
      "d2.md": "@include ./d3.md",
      "d3.md": "# Deep",
    });
    const deepDeck = parseDeck("@include ./d1.md", {
      file: "deck.md",
      includeResolver: deepResolver,
      maxIncludeDepth: 2,
    });
    expect(deepDeck.diagnostics[0]?.code).toBe("NEG-INCLUDE-004");

    const missingDeck = parseDeck("@include ./missing.md", {
      file: "deck.md",
      includeResolver: makeMemoryResolver({}),
    });
    expect(missingDeck.diagnostics[0]?.code).toBe("NEG-INCLUDE-005");

    const noResolverDeck = parseDeck("@include ./a.md", { file: "deck.md" });
    expect(noResolverDeck.diagnostics[0]?.code).toBe("NEG-INCLUDE-005");
  });
});

describe("URL sanitization, HTML blocking, and Python/SQL code comments", () => {
  it("sanitizes dangerous hrefs and warns on raw HTML", () => {
    expect(sanitizeHref("https://example.com")).toBe("https://example.com");
    expect(sanitizeHref("./page.html")).toBe("./page.html");
    expect(sanitizeHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeHref("java\tscript:alert(1)")).toBeNull();
    expect(sanitizeHref("data:text/html,<script>x</script>")).toBeNull();
    expect(sanitizeHref("//evil.example/x")).toBeNull();

    const md = `# Security

[bad](javascript:alert(1)) and [ok](https://negar.dev)

<script>alert(1)</script>

![diagram](./fig.png) {anim=fade click}
`;
    const deck = parseDeck(md, { file: "sec.md" });
    expect(deck.diagnostics.filter((d) => d.code === "NEG-PARSE-008")).toHaveLength(2);
    const imgEl = deck.slides[0]?.elements.find((e) => e.kind === "image");
    expect(imgEl).toBeDefined();
    expect(deck.slides[0]?.animations).toHaveLength(1);
  });

  it("extracts inline Persian comments for Python and SQL while skipping URLs and strings", () => {
    const md = `\`\`\`py
url = "https://example.com/#frag" # آدرس نمونه
\`\`\`
---
\`\`\`sql
SELECT * FROM t; -- واکشی سطرها
\`\`\`
---
\`\`\`js
const u = "https://example.com"; // لینک خارجی
\`\`\``;

    const deck = parseDeck(md);
    const py = deck.slides[0]?.elements[0];
    expect(py?.kind === "code" && py.lines[0]?.comment?.text).toBe("آدرس نمونه");
    const sql = deck.slides[1]?.elements[0];
    expect(sql?.kind === "code" && sql.lines[0]?.comment?.text).toBe("واکشی سطرها");
    const js = deck.slides[2]?.elements[0];
    expect(js?.kind === "code" && js.lines[0]?.comment?.text).toBe("لینک خارجی");
  });

  it("handles invalid frontmatter transition objects, backtick fence info strings, and missing mdast positions", () => {
    const badObjDeck = parseDeck(
      `---
dir: sideways
digits: roman
aspectRatio: "21:9"
transition:
  type: invalid
  durationMs: -5
  direction: diagonal
---

{layout=content}

# Valid
`,
      { file: "bad-fm.md" },
    );
    expect(badObjDeck.diagnostics.filter((d) => d.code === "NEG-PARSE-002").length).toBe(5);
    expect(badObjDeck.slides[0]?.layout).toBe("content");

    const badTypeDeck = parseDeck("---\ntransition: 123\n---\n\n# Ok\n", { file: "bad-tr.md" });
    expect(badTypeDeck.diagnostics.some((d) => d.code === "NEG-PARSE-002")).toBe(true);

    expect(matchFenceOpen("```js`bad")).toBeNull();
    expect(matchFenceOpen("```js")?.info).toBe("js");
    expect(mapMdastLocation([{ text: "hi", line: 7, file: "a.md" }], undefined, "a.md")).toEqual({
      line: 7,
      column: 1,
      file: "a.md",
    });
    expect(mapMdastLocation([], undefined, "fallback.md")).toEqual({
      line: 1,
      column: 1,
      file: "fallback.md",
    });
  });

  it("parses inline math spans and display math blocks with optional animations", () => {
    const md = `## ریاضی

مقدار $O(n \\log n)$ در جمله‌ی فارسی

$$ {anim=fade-up click duration=0.5s}
\\frac{a+b}{c-d}
$$
`;
    const deck = parseDeck(md, { file: "math-parse.md" });
    expect(deck.diagnostics).toEqual([]);
    const slide = deck.slides[0];
    const textEl = slide?.elements.find((e) => e.kind === "text");
    expect(textEl?.kind === "text" && textEl.paragraphs[0]?.spans.some((s) => s.style?.math)).toBe(
      true,
    );
    const mathEl = slide?.elements.find((e) => e.kind === "math");
    expect(mathEl?.kind === "math" && mathEl.latex).toBe("\\frac{a+b}{c-d}");
    expect(slide?.animations).toHaveLength(1);
    expect(slide?.animations[0]?.from).toBe("bottom");
  });

  it("keeps ordinary dollar signs and escaped \\$ as plain text while parsing real math", () => {
    const md = `## قیمت و ریاضی

قیمت $5 تا $10 است

هزینه $100 و سود $20

قیمت \\$5 تا \\$10 است

مقدار \\$x\\$ در متن

فروش $1,000 تا $2,500 دلار

نرخ $ 5 تا $ 10

بازه ($5) و ($10)

قیمت $۵ تا $۱۰ است

قیمت $5 تا $10 و فرمول $x + 1$ است

کد درون‌خطی \`$5 تا $10\` و مقدار تنها $5 است

مقدار $a$ و $b$، ($x$).

\`\`\`sh
echo "$5 تا $10"
\`\`\`

$$
\\text{\\$5} + x
$$

| شرح | مبلغ | پیچیدگی |
| --- | --- | --- |
| هزینه | $5 تا $10 | $O(n \\log n)$ |
`;
    const deck = parseDeck(md, { file: "dollar.md" });
    expect(deck.diagnostics).toEqual([]);
    const els = deck.slides[0]?.elements ?? [];
    const textEls = els.filter((e) => e.kind === "text");
    const spansOf = (idx: number) =>
      textEls[idx]?.kind === "text" ? (textEls[idx]?.paragraphs[0]?.spans ?? []) : [];

    // Currency-only lines must have zero math spans and preserve exact `$` text.
    expect(spansOf(0)).toEqual([{ text: "قیمت $5 تا $10 است" }]);
    expect(spansOf(1)).toEqual([{ text: "هزینه $100 و سود $20" }]);
    expect(spansOf(2)).toEqual([{ text: "قیمت $5 تا $10 است" }]);
    expect(spansOf(3)).toEqual([{ text: "مقدار $x$ در متن" }]);
    expect(spansOf(4)).toEqual([{ text: "فروش $1,000 تا $2,500 دلار" }]);
    expect(spansOf(5)).toEqual([{ text: "نرخ $ 5 تا $ 10" }]);
    expect(spansOf(6)).toEqual([{ text: "بازه ($5) و ($10)" }]);
    expect(spansOf(7)).toEqual([{ text: "قیمت $۵ تا $۱۰ است" }]);

    // Mixed currency + real inline math on the same line: currency stays text, formula parses as math.
    expect(spansOf(8)).toEqual([
      { text: "قیمت $5 تا $10 و فرمول " },
      { text: "x + 1", style: { math: true } },
      { text: " است" },
    ]);

    // Inline code and lone `$5` stay non-math.
    const codeLine = spansOf(9);
    expect(codeLine.some((s) => s.style?.math)).toBe(false);
    expect(codeLine.some((s) => s.style?.code && s.text === "$5 تا $10")).toBe(true);

    // Real inline math followed by punctuation still parses.
    expect(
      spansOf(10)
        .filter((s) => s.style?.math)
        .map((s) => s.text),
    ).toEqual(["a", "b", "x"]);

    // Table cell keeps `$5 تا $10` plain while parsing `$O(n \log n)$` as math.
    const table = els.find((e) => e.kind === "table");
    expect(table?.kind).toBe("table");
    if (table?.kind === "table") {
      expect(table.rows[0]?.[1]?.paragraphs[0]?.spans).toEqual([{ text: "$5 تا $10" }]);
      expect(table.rows[0]?.[2]?.paragraphs[0]?.spans).toEqual([
        { text: "O(n \\log n)", style: { math: true } },
      ]);
    }

    // Fenced code and display math remain untouched.
    const codeEl = els.find((e) => e.kind === "code");
    expect(codeEl?.kind === "code" && codeEl.code).toContain("$5 تا $10");
    const displayMath = els.find((e) => e.kind === "math");
    expect(displayMath?.kind === "math" && displayMath.latex).toBe("\\text{\\$5} + x");

    // Edge cases for maskCurrencyDollars linear guard (unclosed backticks, `$$`, repeated `$5 `).
    expect(maskCurrencyDollars("no dollars").sentinel).toBeNull();
    const unclosedTick = maskCurrencyDollars("قیمت `$5 تا $10");
    expect(unclosedTick.sentinel).not.toBeNull();
    const doubleInline = maskCurrencyDollars("$$x$$ و $5 تا $10");
    expect(doubleInline.text.startsWith("$$x$$")).toBe(true);
    const manyDollars = maskCurrencyDollars("$5 ".repeat(1000));
    expect(manyDollars.text.includes("$")).toBe(false);
    const mixedParagraph = maskCurrencyDollars("قیمت $5\n\nفرمول $x$");
    expect(mixedParagraph.text.endsWith("$x$")).toBe(true);
    const beforeDisplay = maskCurrencyDollars("قیمت $5 $$\n\\frac{1}{2}\n$$");
    expect(beforeDisplay.text.endsWith("$$")).toBe(true);
    const escapedInsideMath = maskCurrencyDollars("$\\text{\\$5} + x$");
    expect(escapedInsideMath.text).toBe("$\\text{\\$5} + x$");
  });

  it("attaches trailing {anim=...} and {dir=...} to GFM tables and warns on unsupported attrs across blocks", () => {
    const tableMd = `## جدول با انیمیشن

| ستون ۱ | ستون ۲ |
| --- | --- |
| الف | ب |
{anim=fade-up click duration=0.6s dir=ltr}

| ج | د |
| --- | --- |
| ۱ | ۲ |

{transition=fade}
`;
    const tableDeck = parseDeck(tableMd, { file: "table-anim.md" });
    expect(tableDeck.diagnostics).toEqual([]);
    const tables = tableDeck.slides[0]?.elements.filter((e) => e.kind === "table") ?? [];
    expect(tables).toHaveLength(2);
    expect(tables[0]?.kind === "table" && tables[0].dir).toBe("ltr");
    expect(tables[0]?.kind === "table" && tables[0].animation?.effect).toBe("fade");
    expect(tables[0]?.kind === "table" && tables[0].animation?.from).toBe("bottom");
    expect(tables[0]?.kind === "table" && tables[0].animation?.durationMs).toBe(600);
    expect(tableDeck.slides[0]?.animations).toHaveLength(1);
    expect(tableDeck.slides[0]?.animations[0]?.targetId).toBe(tables[0]?.id);
    expect(tableDeck.slides[0]?.transition?.type).toBe("fade");

    const warnMd = `## تیتر {highlight="1" foo=bar .fancy}

متن ساده {layout=code transition=fade delay=0.2s bar}

- مورد {highlight="2" with}

![img](./a.png) {dir=ltr .title-slide}

\`\`\`js {dir=ltr}
const x = 1;
\`\`\`

\`\`\`js {hilight="1"}
const y = 2;
\`\`\`

$$ {dir=ltr}
x + 1
$$

$$ {anmi=fade}
y + 1
$$

| الف | ب |
| --- | --- |
| ۱ | ۲ |
{anim=fade click highlight="1" layout=code}

---

## اسلاید دوم

{anim=fade}
`;
    const warnDeck = parseDeck(warnMd, { file: "unsupported.md" });
    const warnings = warnDeck.diagnostics.filter(
      (d) => d.code === "NEG-PARSE-005" && d.severity === "warning",
    );
    const msgs = warnings.map((w) => w.message);
    expect(msgs.some((m) => m.includes("'highlight'") && m.includes("heading"))).toBe(true);
    expect(msgs.some((m) => m.includes("'foo'") && m.includes("heading"))).toBe(true);
    expect(msgs.some((m) => m.includes("'.fancy'") && m.includes("heading"))).toBe(true);
    expect(msgs.some((m) => m.includes("'layout'") && m.includes("paragraph"))).toBe(true);
    expect(msgs.some((m) => m.includes("'transition'") && m.includes("paragraph"))).toBe(true);
    expect(msgs.some((m) => m.includes("'delay'") && m.includes("paragraph"))).toBe(true);
    expect(msgs.some((m) => m.includes("'bar'") && m.includes("paragraph"))).toBe(true);
    expect(msgs.some((m) => m.includes("'highlight'") && m.includes("list-item"))).toBe(true);
    expect(msgs.some((m) => m.includes("'with'") && m.includes("list-item"))).toBe(true);
    expect(msgs.some((m) => m.includes("'dir'") && m.includes("image"))).toBe(true);
    expect(msgs.some((m) => m.includes("'.title-slide'") && m.includes("image"))).toBe(true);
    expect(msgs.some((m) => m.includes("'dir'") && m.includes("code"))).toBe(true);
    expect(msgs.some((m) => m.includes("misspelled") && wLine(warnings, "hilight"))).toBe(true);
    expect(msgs.some((m) => m.includes("'dir'") && m.includes("math"))).toBe(true);
    expect(msgs.some((m) => m.includes("'highlight'") && m.includes("table"))).toBe(true);
    expect(msgs.some((m) => m.includes("'layout'") && m.includes("table"))).toBe(true);
    expect(msgs.some((m) => m.includes("'anim'") && m.includes("slide"))).toBe(true);
    expect(warnings.every((w) => w.location.file === "unsupported.md" && w.location.line > 0)).toBe(
      true,
    );
  });
});

function wLine(
  warnings: readonly { suggestion: string; location: { line: number } }[],
  key: string,
): boolean {
  return warnings.some(
    (w) => w.suggestion.includes("highlight") && key === "hilight" && w.location.line === 13,
  );
}
