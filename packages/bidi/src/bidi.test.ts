import { type BidiRun, parseDeck } from "@negar/core";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyBidiToDeck,
  convertDigitsForRuns,
  detectDirection,
  isolateForHtml,
  LRI,
  mapOutsideMath,
  normalizePersianChars,
  PDI,
  RLI,
  segmentBidiRuns,
  stripIsolates,
  toLatinDigits,
  toPersianDigits,
  wrapHtmlIsolates,
} from "./index.ts";

const HIDDEN_BIDI_RE = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

function countHidden(str: string): number {
  return (str.match(HIDDEN_BIDI_RE) ?? []).length;
}

function assertInvariants(input: string, runs: BidiRun[]): void {
  const joined = runs.map((r) => r.text).join("");
  expect(joined).toBe(input);
  expect(countHidden(joined)).toBe(countHidden(input));
  for (let i = 0; i < runs.length; i += 1) {
    const cur = runs[i];
    expect(cur?.text.length).toBeGreaterThan(0);
    expect(cur?.dir).toBe(cur?.lang === "fa-IR" ? "rtl" : "ltr");
    if (i > 0) {
      expect(cur?.lang).not.toBe(runs[i - 1]?.lang);
    }
  }
  expect(segmentBidiRuns(input, "fa-IR")).toEqual(runs);
}

const fa = (text: string): BidiRun => ({ text, lang: "fa-IR", dir: "rtl" });
const en = (text: string): BidiRun => ({ text, lang: "en-US", dir: "ltr" });

describe("segmentBidiRuns (migrated & hardened from Phase 0 spike)", () => {
  const exactCases: Array<{ name: string; input: string; expected: BidiRun[] }> = [
    { name: "empty string", input: "", expected: [] },
    { name: "whitespace only", input: "   ", expected: [fa("   ")] },
    {
      name: "generic type std::vector<int>",
      input: "ساختار std::vector<int> سریع است.",
      expected: [fa("ساختار "), en("std::vector<int>"), fa(" سریع است.")],
    },
    {
      name: "nested generic Map<String, List<Integer>>",
      input: "نوع Map<String, List<Integer>> است.",
      expected: [fa("نوع "), en("Map<String, List<Integer>>"), fa(" است.")],
    },
    {
      name: "Theta(n) Greek complexity",
      input: "زمان اجرا Θ(n) است.",
      expected: [fa("زمان اجرا "), en("Θ(n)"), fa(" است.")],
    },
    {
      name: "Greek Sigma and alpha with math operators",
      input: "مجموع Σ و ضریب α برای x ≤ y → z ≥ 0 است.",
      expected: [
        fa("مجموع "),
        en("Σ"),
        fa(" و ضریب "),
        en("α"),
        fa(" برای "),
        en("x ≤ y → z ≥ 0"),
        fa(" است."),
      ],
    },
    {
      name: "nested English call f(g(x[0]))",
      input: "مقدار f(g(x[0])) چاپ می‌شود.",
      expected: [fa("مقدار "), en("f(g(x[0]))"), fa(" چاپ می‌شود.")],
    },
    {
      name: "nested Persian + English parens",
      input: "در (الگوریتم (Binary Search) سریع) ببین.",
      expected: [fa("در (الگوریتم "), en("(Binary Search)"), fa(" سریع) ببین.")],
    },
    {
      name: "unmatched open paren",
      input: "تابع (بدون بسته شدن",
      expected: [fa("تابع (بدون بسته شدن")],
    },
    {
      name: "unmatched close paren",
      input: "پایان بدون باز شدن)",
      expected: [fa("پایان بدون باز شدن)")],
    },
    { name: "unmatched quote", input: 'متن "گیومه‌ی ناقص', expected: [fa('متن "گیومه‌ی ناقص')] },
    {
      name: "emoji with Persian and digits",
      input: "عالی! 🚀 نتیجه ۱۰۰٪ درست است ✅",
      expected: [fa("عالی! 🚀 نتیجه ۱۰۰٪ درست است ✅")],
    },
    {
      name: "empty attached brackets int[]",
      input: "آرایه‌ی int[] arr = {1, 2, 3}; است.",
      expected: [fa("آرایه‌ی "), en("int[] arr = {1, 2, 3}"), fa("; است.")],
    },
    {
      name: "Persian parens wrapping English",
      input: "مرتب‌سازی ادغامی (Merge Sort) سریع است.",
      expected: [fa("مرتب‌سازی ادغامی "), en("(Merge Sort)"), fa(" سریع است.")],
    },
    {
      name: "suffixes C++ and 42%",
      input: "زبان C++ با دقت 42% خوب است.",
      expected: [fa("زبان "), en("C++"), fa(" با دقت "), en("42%"), fa(" خوب است.")],
    },
    {
      name: "CLI flags --plugin, -v, -O2 without backticks",
      input: "افزونه‌ها فقط با پرچم صریح --plugin و -v و -O2 اجرا می‌شوند",
      expected: [
        fa("افزونه‌ها فقط با پرچم صریح "),
        en("--plugin"),
        fa(" و "),
        en("-v"),
        fa(" و "),
        en("-O2"),
        fa(" اجرا می‌شوند"),
      ],
    },
    {
      name: "CLI flag inside Persian guillemets and parens",
      input: "با گزینه «--plugin» یا (فقط -v) اجرا کن",
      expected: [fa("با گزینه «"), en("--plugin"), fa("» یا (فقط "), en("-v"), fa(") اجرا کن")],
    },
    {
      name: "file paths without backticks",
      input: "فایل ./src/index.ts و ../config.yaml و /usr/bin/node و ~/negar و .env را ببین",
      expected: [
        fa("فایل "),
        en("./src/index.ts"),
        fa(" و "),
        en("../config.yaml"),
        fa(" و "),
        en("/usr/bin/node"),
        fa(" و "),
        en("~/negar"),
        fa(" و "),
        en(".env"),
        fa(" را ببین"),
      ],
    },
    {
      name: "Windows file path without backticks",
      input: "مسیر C:\\Users\\Ali\\deck.md باز است",
      expected: [fa("مسیر "), en("C:\\Users\\Ali\\deck.md"), fa(" باز است")],
    },
    {
      name: "preserves normal Persian hyphens and spaced dashes",
      input: "کتاب-مقاله و این - آن و - شروع و کلمه-v و سلام - plugin",
      expected: [
        fa("کتاب-مقاله و این - آن و - شروع و کلمه-"),
        en("v"),
        fa(" و سلام - "),
        en("plugin"),
      ],
    },
    {
      name: "preserves C++20 and ADR-0002",
      input: "استاندارد C++20 مطابق ADR-0002 است.",
      expected: [fa("استاندارد "), en("C++20"), fa(" مطابق "), en("ADR-0002"), fa(" است.")],
    },
  ];

  for (const tc of exactCases) {
    it(tc.name, () => {
      const actual = segmentBidiRuns(tc.input, "fa-IR");
      assertInvariants(tc.input, actual);
      expect(actual).toEqual(tc.expected);
    });
  }

  it("satisfies invariants across 1,500 fast-check property runs and deep/long stress inputs", () => {
    const mixedChars = [
      "ا",
      "ب",
      "پ",
      "س",
      "ل",
      "ی",
      "ک",
      "\u200C",
      "،",
      "؛",
      "؟",
      "٪",
      "۴",
      "۲",
      "a",
      "z",
      "A",
      "Z",
      "0",
      "9",
      "Θ",
      "Σ",
      "α",
      "≤",
      "≥",
      "→",
      " ",
      "\t",
      "(",
      ")",
      "[",
      "]",
      "{",
      "}",
      "<",
      ">",
      '"',
      "'",
      ":",
      ";",
      ".",
      ",",
      "/",
      "\\",
      "-",
      "+",
      "=",
      "&",
      "|",
      "%",
      "🚀",
      "✅",
    ];
    const mixedStringArb = fc
      .array(fc.constantFrom(...mixedChars), { maxLength: 120 })
      .map((arr) => arr.join(""));

    fc.assert(
      fc.property(mixedStringArb, (input) => {
        assertInvariants(input, segmentBidiRuns(input, "fa-IR"));
      }),
      { numRuns: 1000 },
    );

    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (input) => {
        assertInvariants(input, segmentBidiRuns(input, "fa-IR"));
      }),
      { numRuns: 500 },
    );

    const deepNested = `${"(".repeat(200)}x${")".repeat(200)}`;
    assertInvariants(deepNested, segmentBidiRuns(deepNested, "fa-IR"));
    const longMixed = "ساختار std::vector<int> و Θ(n) ≤ Σ α → ".repeat(200);
    assertInvariants(longMixed, segmentBidiRuns(longMixed, "fa-IR"));
  });
});

describe("direction detection, isolates, digits, and normalization", () => {
  it("detects paragraph direction from first strong character", () => {
    expect(detectDirection("سلام Merge Sort")).toBe("rtl");
    expect(detectDirection("Merge Sort مرتب‌سازی")).toBe("ltr");
    expect(detectDirection("123 !?", "ltr")).toBe("ltr");
    expect(detectDirection("123 !?", "rtl")).toBe("rtl");
  });

  it("wraps opposite-direction runs with HTML isolates and strips isolates for PPTX", () => {
    const htmlFa = isolateForHtml("ساختار std::vector<int> است.", "fa-IR");
    expect(htmlFa).toBe(`ساختار ${LRI}std::vector<int>${PDI} است.`);
    expect(stripIsolates(htmlFa)).toBe("ساختار std::vector<int> است.");

    const htmlEn = wrapHtmlIsolates(segmentBidiRuns("Title فارسی here", "en-US"), "en-US");
    expect(htmlEn).toBe(`Title ${RLI}فارسی${PDI} here`);
  });

  it("converts digits according to mode while leaving technical en-US runs untouched", () => {
    expect(toPersianDigits("0123456789 ٠١٢")).toBe("۰۱۲۳۴۵۶۷۸۹ ۰۱۲");
    expect(toLatinDigits("۰۱۲۳۴۵۶۷۸۹ ٠١٢")).toBe("0123456789 012");

    const runs: BidiRun[] = [fa("فصل 3 با "), en("O(1)"), fa(" و ۲ نکته")];
    expect(convertDigitsForRuns(runs, "persian")).toEqual([
      fa("فصل ۳ با "),
      en("O(1)"),
      fa(" و ۲ نکته"),
    ]);
    expect(convertDigitsForRuns(runs, "latin")).toEqual([
      fa("فصل 3 با "),
      en("O(1)"),
      fa(" و 2 نکته"),
    ]);
  });

  it("normalizes Arabic Yeh/Kaf outside math expressions only", () => {
    const norm = normalizePersianChars("كلاس و يادگيرى");
    expect(norm.text).toBe("کلاس و یادگیری");
    expect(norm.changes).toHaveLength(4);

    const mathPreserved = mapOutsideMath(
      "كلاس $ك + ي$ و ياد $a\\$b$",
      (part) => normalizePersianChars(part).text,
    );
    expect(mathPreserved).toBe("کلاس $ك + ي$ و یاد $a\\$b$");

    const currencyNormalized = mapOutsideMath(
      "كتاب $5 تا يادداشت $10 و $$ك + ي$$",
      (part) => normalizePersianChars(part).text,
    );
    expect(currencyNormalized).toBe("کتاب $5 تا یادداشت $10 و $$ك + ي$$");
  });
});

describe("applyBidiToDeck (IR-only normalization & runs)", () => {
  it("normalizes prose, preserves code/URL/math, converts digits, and segments comments", () => {
    const md = `---
title: كلاس الگوريتم
lang: fa
digits: persian
---

# يادگيرى std::vector<int>

در فصل 3 از \`كلاس\` و [مستند](https://example.com/ك) و فرمول $x_1 = 2$ استفاده كن.

\`\`\`java
String s = "كلاس 123"; // كلاس O(n)
\`\`\`
`;
    const parsed = parseDeck(md, { file: "bidi.md" });
    const processed = applyBidiToDeck(parsed);

    expect(processed.metadata.title).toBe("کلاس الگوریتم");
    const slide = processed.slides[0];
    const heading = slide?.elements[0];
    expect(heading?.kind).toBe("heading");
    if (heading?.kind === "heading") {
      expect(heading.paragraph.spans[0]?.runs).toEqual([fa("یادگیری "), en("std::vector<int>")]);
    }

    const para = slide?.elements[1];
    if (para?.kind === "text") {
      const spans = para.paragraphs[0]?.spans ?? [];
      const inlineCode = spans.find((s) => s.style?.code);
      expect(inlineCode?.text).toBe("كلاس");
      const link = spans.find((s) => s.style?.href);
      expect(link?.style?.href).toBe("https://example.com/ك");
      const mathSpan = spans.find((s) => s.style?.math);
      expect(mathSpan?.text).toBe("x_1 = 2");
      expect(mathSpan?.lang).toBe("en-US");
      expect(mathSpan?.dir).toBe("ltr");
      const joinedText = spans.map((s) => s.text).join("");
      expect(joinedText).toContain("کن.");
      // Ensure zero hidden BiDi control chars in PPTX-ready runs.
      const joinedRuns = spans
        .flatMap((s) => s.runs ?? [])
        .map((r) => r.text)
        .join("");
      expect(countHidden(joinedRuns)).toBe(0);
    }

    const code = slide?.elements[2];
    if (code?.kind === "code") {
      // Code text and inline comment raw text remain un-rewritten; only comment.runs populated.
      expect(code.code).toBe('String s = "كلاس 123"; // كلاس O(n)');
      expect(code.lines[0]?.comment?.runs).toEqual([fa("كلاس "), en("O(n)")]);
    }
  });

  it("handles nested lists, two-column slides, tables, images, dividers, and escaped dollars", () => {
    const md = `---
lang: fa
digits: persian
---

- كلاس اول
  - زيرمجموعه 2

::: columns 60/40
| ستون | مقدار |
|---|---|
| كلاس | 3 |
+++
![نمودار](./fig.png)

***
:::
`;
    const processed = applyBidiToDeck(parseDeck(md, { file: "all-elements.md" }));
    expect(processed.slides[0]?.columnElements).toHaveLength(2);
    const table = processed.slides[0]?.columnElements?.[0]?.[0];
    expect(table?.kind).toBe("table");
    if (table?.kind === "table") {
      expect(table.rows[0]?.[0]?.paragraphs[0]?.spans[0]?.text).toBe("کلاس");
      expect(table.rows[0]?.[1]?.paragraphs[0]?.spans[0]?.text).toBe("۳");
    }
    const list = processed.slides[0]?.elements[0];
    expect(list?.kind).toBe("list");
    if (list?.kind === "list") {
      expect(list.items[0]?.paragraph.spans[0]?.text).toBe("کلاس اول");
      expect(list.items[0]?.children?.[0]?.items[0]?.paragraph.spans[0]?.text).toBe("زیرمجموعه ۲");
    }
  });

  it("normalizes Arabic Yeh/Kaf in memory and algorithm titles and labels", () => {
    const md = `---
lang: fa
---

::: memory
title: كلاس حافظه يادگيرى
stack:
  - p = ptr:h1
heap:
  - id: h1
    label: آرايه كوچك
    cells: [1, 2]
:::

::: algorithm mergesort
title: مرتب‌سازى كوچك
input: [4, 2, 1]
:::

::: algorithm bfs
title: پيمايش گراف يادگيرى
start: A
edges:
  - A -> B, C
:::
`;
    const processed = applyBidiToDeck(parseDeck(md, { file: "stage3-bidi.md" }));
    const mem = processed.slides[0]?.elements[0];
    const ms = processed.slides[0]?.elements[1];
    const bfs = processed.slides[0]?.elements[2];
    expect(mem?.kind === "memory" && mem.title).toBe("کلاس حافظه یادگیری");
    expect(mem?.kind === "memory" && mem.heap[0]?.label).toBe("آرایه کوچک");
    expect(ms?.kind === "algorithm" && ms.title).toBe("مرتب‌سازی کوچک");
    expect(bfs?.kind === "algorithm" && bfs.title).toBe("پیمایش گراف یادگیری");
  });

  it("normalizes QR caption without altering payload or module matrix", () => {
    const md = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "::: qr",
      "url: https://example.com/k",
      "label: كد <<يك>>",
      ":::",
    ].join("\n");
    const processed = applyBidiToDeck(parseDeck(md, { file: "qr.md" }));
    const qr = processed.slides[0]?.elements.find((e) => e.kind === "qr");
    expect(qr?.kind).toBe("qr");
    if (qr?.kind === "qr") {
      expect(qr.payload).toBe("https://example.com/k");
      expect(qr.label).toBe("کد «یک»");
    }
  });

  it("normalizes Arabic Yeh/Kaf and guillemets in flowchart and sequence diagram labels", () => {
    const fcMd = [
      "---",
      "lang: fa",
      "dir: rtl",
      "---",
      "",
      "```mermaid",
      "flowchart TD",
      '    subgraph G["گروه <<يك>>"]',
      '        A["كلاس اول"] -->|"تاييد"| B["پايان"]',
      "    end",
      "```",
      "",
      "---",
      "",
      "```mermaid",
      "sequenceDiagram",
      "    participant C as كلاينت",
      "    participant S as سرور",
      "    C->>S: درخواست <<ورود>>",
      "    Note over C,S: بررسي",
      "    S-->>C: تاييد",
      "```",
    ].join("\n");

    const processed = applyBidiToDeck(parseDeck(fcMd, { file: "diag.md" }));
    const fc = processed.slides[0]?.elements.find((e) => e.kind === "diagram");
    expect(fc?.kind).toBe("diagram");
    if (fc?.kind === "diagram") {
      expect(fc.groups?.[0]?.label).toBe("گروه «یک»");
      expect(fc.nodes?.some((n) => n.label === "کلاس اول")).toBe(true);
      expect(fc.edges?.[0]?.label).toBe("تایید");
    }
    const seq = processed.slides[1]?.elements.find((e) => e.kind === "diagram");
    expect(seq?.kind).toBe("diagram");
    if (seq?.kind === "diagram") {
      expect(seq.participants?.[0]?.label).toBe("کلاینت");
      expect(seq.messages?.[0]?.label).toBe("درخواست «ورود»");
      expect(seq.notes?.[0]?.lines[0]).toBe("بررسی");
    }
  });
});
