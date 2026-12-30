import { describe, expect, it } from "vitest";
import { DeckIRSchema, parseDeck } from "./index.ts";

describe("Phase 3 Stage 3: morph, ::: memory, ::: algorithm", () => {
  it("parses transition: morph (default 800ms) and morph=<id> attributes", () => {
    const md = `---
lang: fa
transition: morph
---

# عنوان {morph=hero_title}

متن توضیحی {morph=body-card}

---

## عنوان دوم {transition=morph morph=hero_title}

![تصویر](./missing.png) {morph=hero_img}

\`\`\`ts {morph=code_box}
const x = 1;
\`\`\`
`;
    const deck = parseDeck(md, { file: "morph.md" });
    expect(deck.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(deck.slides[0]?.transition?.type).toBe("morph");
    expect(deck.slides[0]?.transition?.durationMs).toBe(800);
    expect(deck.slides[1]?.transition?.type).toBe("morph");

    const h1 = deck.slides[0]?.elements[0];
    const t1 = deck.slides[0]?.elements[1];
    const h2 = deck.slides[1]?.elements[0];
    const img = deck.slides[1]?.elements[1];
    const code = deck.slides[1]?.elements[2];
    expect(h1?.kind === "heading" && h1.morphId).toBe("hero_title");
    expect(t1?.kind === "text" && t1.morphId).toBe("body-card");
    expect(h2?.kind === "heading" && h2.morphId).toBe("hero_title");
    expect(img?.kind === "image" && img.morphId).toBe("hero_img");
    expect(code?.kind === "code" && code.morphId).toBe("code_box");
  });

  it("rejects invalid morph ids with NEG-PARSE-005", () => {
    const md = `# عنوان {morph="bad id!"}`;
    const deck = parseDeck(md, { file: "bad-morph.md" });
    const errs = deck.diagnostics.filter((d) => d.code === "NEG-PARSE-005");
    expect(errs.length).toBeGreaterThanOrEqual(1);
    expect(errs[0]?.location.line).toBe(1);
  });

  it("parses declarative ::: memory blocks with stack frames, heap cells, highlight, and ptr:<id>", () => {
    const md = `---
lang: fa
---

# حافظه

::: memory
title: چیدمان آرایه‌ی پویا در حافظه
stack:
  - n = 4
  - arr = ptr:buf1
heap:
  - id: buf1
    label: آرایه روی هیپ
    cells: [10, 20, 30, 40]
    highlight: [1, 3, 99]
  - id: flag
    cells: [true]
    highlight: 0
:::
`;
    const deck = parseDeck(md, { file: "mem.md" });
    expect(deck.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const mem = deck.slides[0]?.elements[1];
    expect(mem?.kind).toBe("memory");
    if (mem?.kind === "memory") {
      expect(mem.title).toBe("چیدمان آرایه‌ی پویا در حافظه");
      expect(mem.stack).toEqual([
        { name: "n", value: "4" },
        { name: "arr", value: "→ buf1", ptrTarget: "buf1" },
      ]);
      expect(mem.heap[0]?.highlight).toEqual([1, 3]);
      expect(mem.heap[1]?.cells).toEqual(["true"]);
      expect(mem.heap[1]?.highlight).toEqual([0]);
    }
  });

  it("emits NEG-MEMORY-001 on empty, invalid YAML, bad schema, malformed stack, empty var, dangling ptr, and empty block", () => {
    const cases: Array<{ name: string; body: string; expectedSubstring: string }> = [
      { name: "empty", body: "", expectedSubstring: "Empty" },
      { name: "bad yaml", body: "stack: [unterminated", expectedSubstring: "Invalid YAML" },
      {
        name: "bad schema",
        body: "unknownKey: 123",
        expectedSubstring: "Invalid '::: memory' schema",
      },
      {
        name: "missing equals",
        body: "stack:\n  - x 42",
        expectedSubstring: "Expected 'name = value'",
      },
      {
        name: "missing var",
        body: "stack:\n  - = 42",
        expectedSubstring: "missing a variable name",
      },
      {
        name: "dangling ptr",
        body: "stack:\n  - p = ptr:nope",
        expectedSubstring: "unknown heap object 'nope'",
      },
      { name: "no entries", body: "title: خالی", expectedSubstring: "at least one stack entry" },
    ];
    for (const tc of cases) {
      const md = `::: memory\n${tc.body}\n:::`;
      const deck = parseDeck(md, { file: `${tc.name}.md` });
      const err = deck.diagnostics.find((d) => d.code === "NEG-MEMORY-001");
      expect(err, tc.name).toBeDefined();
      expect(err?.message, tc.name).toContain(tc.expectedSubstring);
    }
  });

  it("parses ::: algorithm mergesort deterministically with Persian/English labels and registers click steps", () => {
    const mdFa = `---
lang: fa
---

::: algorithm mergesort
title: مرتب‌سازی ادغامی
input: [38, 27, 43, 10]
:::
`;
    const deckFa = parseDeck(mdFa, { file: "ms-fa.md" });
    expect(deckFa.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const algoFa = deckFa.slides[0]?.elements[0];
    expect(algoFa?.kind).toBe("algorithm");
    if (algoFa?.kind === "algorithm") {
      expect(algoFa.algorithmType).toBe("mergesort");
      const steps = algoFa.mergeSortSteps ?? [];
      expect(steps.length).toBeGreaterThanOrEqual(4);
      expect(steps[0]?.array).toEqual([38, 27, 43, 10]);
      expect(steps[steps.length - 1]?.array).toEqual([10, 27, 38, 43]);
      expect(steps[0]?.label).toContain("آرایه‌ی اولیه");
      expect(deckFa.slides[0]?.animations.length).toBe(steps.length - 1);
      expect(deckFa.slides[0]?.animations[0]?.targetId).toBe(`${algoFa.id}:step:1`);
    }

    const mdEn = `---
lang: en
---

::: algorithm mergesort
input: [5, 1, 4, 2]
:::
`;
    const deckEn = parseDeck(mdEn, { file: "ms-en.md" });
    const algoEn = deckEn.slides[0]?.elements[0];
    expect(algoEn?.kind === "algorithm" && algoEn.mergeSortSteps?.[0]?.label).toContain(
      "Initial array",
    );
  });

  it("parses ::: algorithm bfs deterministically including unreachable nodes and English/Persian labels", () => {
    const md = `---
lang: fa
---

::: algorithm bfs
title: پیمایش عرضی
start: S
edges:
  - S -> A, B
  - A -> C
  - B -> C, D
  - X -> Y
:::
`;
    const deck = parseDeck(md, { file: "bfs.md" });
    expect(deck.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const algo = deck.slides[0]?.elements[0];
    expect(algo?.kind).toBe("algorithm");
    if (algo?.kind === "algorithm") {
      expect(algo.algorithmType).toBe("bfs");
      expect(algo.bfsNodes?.map((n) => n.id)).toEqual(
        expect.arrayContaining(["S", "A", "B", "C", "D", "X", "Y"]),
      );
      expect(algo.bfsSteps?.length).toBeGreaterThanOrEqual(5);
      expect(algo.bfsSteps?.[0]?.queue).toEqual(["S"]);
      expect(algo.bfsSteps?.[algo.bfsSteps.length - 1]?.visited).toEqual(["S", "A", "B", "C", "D"]);
    }
    expect(() =>
      DeckIRSchema.parse({
        irVersion: "1",
        metadata: deck.metadata,
        theme: {
          id: "test",
          name: "Test",
          mode: "light",
          slideSize: { widthIn: 13.333, heightIn: 7.5 },
          colors: {
            background: "#FFFFFF",
            surface: "#F8F7F4",
            surfaceAlt: "#F1EFF9",
            ink: "#111827",
            inkMuted: "#6B7280",
            primary: "#6D4AFF",
            secondary: "#14B8A6",
            accent: "#D97706",
            border: "#E5E7EB",
            codeBackground: "#1E1E2E",
            codeBorder: "#313244",
            codeInk: "#CDD6F4",
            tableHeaderBg: "#6D4AFF",
            tableHeaderInk: "#FFFFFF",
            tableStripeBg: "#F9FAFB",
            error: "#DC2626",
            warning: "#D97706",
          },
          typography: {
            persianFont: "Vazirmatn",
            latinFont: "Sora",
            codeFont: "JetBrains Mono",
            codeFontAdvanceRatio: 0.6001,
            titleSizePt: 36,
            headingSizePt: 26,
            subtitleSizePt: 20,
            bodySizePt: 18,
            tableSizePt: 14,
            captionSizePt: 12,
            codeSizePt: 14,
            lineHeight: 1.4,
            codeLineHeight: 1.4,
          },
          spacing: {
            marginTopIn: 0.6,
            marginRightIn: 0.6,
            marginBottomIn: 0.6,
            marginLeftIn: 0.6,
            gapIn: 0.25,
            boxPaddingIn: 0.2,
            bulletIndentIn: 0.35,
            cornerRadiusIn: 0.1,
          },
          codePalette: {
            background: "#1E1E2E",
            foreground: "#CDD6F4",
            keyword: "#CBA6F7",
            string: "#A6E3A1",
            comment: "#6C7086",
            number: "#FAB387",
            type: "#F9E2AF",
            function: "#89B4FA",
            operator: "#F472B6",
            punctuation: "#CBD5E1",
          },
          rtlMirror: true,
        },
        slides: deck.slides.map(({ elements: _unused, ...rest }) => ({ ...rest, boxes: [] })),
        assets: [],
        fonts: [],
        diagnostics: [],
      }),
    ).not.toThrow();
  });

  it("emits NEG-ALGO-001 on unsupported algorithms, bad YAML, invalid schema, bad edges, and node bounds", () => {
    const cases: Array<{ name: string; md: string; expected: string }> = [
      {
        name: "unsupported",
        md: "::: algorithm quicksort\ninput: [1, 2]\n:::",
        expected: "Unsupported algorithm",
      },
      {
        name: "bad yaml",
        md: "::: algorithm mergesort\ninput: [1, 2\n:::",
        expected: "Invalid YAML",
      },
      {
        name: "bad mergesort schema",
        md: "::: algorithm mergesort\ninput: [1]\n:::",
        expected: "Invalid mergesort spec",
      },
      {
        name: "bad bfs schema",
        md: "::: algorithm bfs\nstart: A\n:::",
        expected: "Invalid BFS spec",
      },
      {
        name: "missing arrow",
        md: "::: algorithm bfs\nstart: A\nedges:\n  - A B\n:::",
        expected: "Expected 'FROM -> TO1, TO2'",
      },
      {
        name: "empty target",
        md: "::: algorithm bfs\nstart: A\nedges:\n  - A -> \n:::",
        expected: "empty",
      },
      {
        name: "too many nodes",
        md: "::: algorithm bfs\nstart: N0\nedges:\n  - N0 -> N1, N2, N3, N4, N5, N6, N7, N8, N9, N10, N11, N12\n:::",
        expected: "between 2 and 12 nodes",
      },
    ];
    for (const tc of cases) {
      const deck = parseDeck(tc.md, { file: `${tc.name}.md` });
      const err = deck.diagnostics.find((d) => d.code === "NEG-ALGO-001");
      expect(err, tc.name).toBeDefined();
      expect(err?.message, tc.name).toContain(tc.expected);
    }

    // Missing algorithm name, invalid BFS YAML, English BFS with cycles, and MAX_STEPS cap.
    const missingArg = parseDeck("::: algorithm\ninput: [1, 2]\n:::", { file: "missing-arg.md" });
    expect(missingArg.diagnostics.some((d) => d.code === "NEG-ALGO-001")).toBe(true);
    const badBfsYaml = parseDeck("::: algorithm bfs\nedges: [unterminated\n:::", {
      file: "bad-bfs-yaml.md",
    });
    expect(badBfsYaml.diagnostics.some((d) => d.code === "NEG-ALGO-001")).toBe(true);
    const enBfs = parseDeck(
      "---\nlang: en\n---\n::: algorithm bfs\nstart: A\nedges:\n  - A -> B, B\n  - B -> A, C\n:::\n",
      { file: "en-bfs.md" },
    );
    expect(enBfs.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const enAlgo = enBfs.slides[0]?.elements[0];
    expect(enAlgo?.kind === "algorithm" && enAlgo.bfsSteps?.[0]?.label).toContain("Start at A");
    expect(enAlgo?.kind === "algorithm" && enAlgo.bfsSteps?.[1]?.label).toContain(
      "Visit A; enqueue: B",
    );
    expect(enAlgo?.kind === "algorithm" && enAlgo.bfsSteps?.[2]?.label).toContain(
      "Visit B; enqueue: C",
    );

    const largeSort = parseDeck(
      "::: algorithm mergesort\ninput: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]\n:::",
      { file: "large-ms.md" },
    );
    const largeAlgo = largeSort.slides[0]?.elements[0];
    expect(
      largeAlgo?.kind === "algorithm" && (largeAlgo.mergeSortSteps?.length ?? 0),
    ).toBeLessThanOrEqual(24);
    expect(largeAlgo?.kind === "algorithm" && largeAlgo.mergeSortSteps?.at(-1)?.array).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);

    const heapOnlyMem = parseDeck("::: memory\nheap:\n  - id: h1\n    cells: [1, 2]\n:::", {
      file: "heap-only.md",
    });
    expect(heapOnlyMem.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  });
});
