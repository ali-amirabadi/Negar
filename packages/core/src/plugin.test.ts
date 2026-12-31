import { describe, expect, it } from "vitest";
import {
  createPluginRegistry,
  type DeckIR,
  layoutDeck,
  type NegarPlugin,
  parseDeck,
  runPluginTransforms,
} from "./index.ts";
import { DEFAULT_SLIDE_SIZES, type ThemeTokens } from "./theme.ts";

const LIGHT: ThemeTokens = {
  id: "negar-light",
  name: "Negar Light",
  mode: "light",
  slideSize: DEFAULT_SLIDE_SIZES["16:9"],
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
  codePalette: {
    background: "#1E1B4B",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C084FC",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#38BDF8",
    operator: "#F472B6",
    punctuation: "#CBD5E1",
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
  rtlMirror: true,
};

describe("Plugin API (ADR-0004, browser-safe core)", () => {
  it("ignores frontmatter plugins field and emits NEG-PLUGIN-001", () => {
    const md = `---
lang: fa
plugins:
  - ./evil.mjs
---

# سلام
`;
    const parsed = parseDeck(md, { file: "untrusted.md" });
    const warn = parsed.diagnostics.find((d) => d.code === "NEG-PLUGIN-001");
    expect(warn?.severity).toBe("warning");
    expect(warn?.location.line).toBe(3);
  });

  it("validates plugin registry duplicates, built-in overrides, bad names, and invalid entries", () => {
    const p1: NegarPlugin = {
      id: "alpha",
      version: "1.0.0",
      directives: {
        notebox: () => ({ elements: [] }),
        quiz: () => ({ elements: [] }),
        "Bad Name": () => ({ elements: [] }),
      },
    };
    const p1Dup: NegarPlugin = { id: "alpha", version: "1.0.0" };
    const pConflict: NegarPlugin = {
      id: "beta",
      version: "1.0.0",
      directives: { notebox: () => ({ elements: [] }) },
    };
    const badMeta = { id: "", version: "" } as NegarPlugin;
    const nonFn = {
      id: "gamma",
      version: "1.0.0",
      directives: { customx: "nope" },
    } as unknown as NegarPlugin;

    const reg = createPluginRegistry([p1, p1Dup, pConflict, badMeta, nonFn]);
    expect(reg.directiveNames.has("notebox")).toBe(true);
    expect(
      reg.diagnostics.some((d) => d.code === "NEG-PLUGIN-004" && d.message.includes("Duplicate")),
    ).toBe(true);
    expect(
      reg.diagnostics.some((d) => d.code === "NEG-PLUGIN-004" && d.message.includes("built-in")),
    ).toBe(true);
    expect(
      reg.diagnostics.some(
        (d) => d.code === "NEG-PLUGIN-004" && d.message.includes("invalid directive"),
      ),
    ).toBe(true);
    expect(
      reg.diagnostics.some((d) => d.code === "NEG-PLUGIN-004" && d.message.includes("conflicts")),
    ).toBe(true);
    expect(reg.diagnostics.filter((d) => d.code === "NEG-PLUGIN-002")).toHaveLength(2);
  });

  it("runs custom directives with attrs and isolates thrown exceptions & invalid IR", () => {
    const okPlugin: NegarPlugin = {
      id: "callout-ok",
      version: "1.0.0",
      directives: {
        callout(ctx) {
          return {
            elements: [
              {
                id: ctx.makeId("co"),
                kind: "text",
                color: ctx.attrs["tone"] === "warn" ? "#B45309" : "#6D4AFF",
                paragraphs: [
                  {
                    id: ctx.makeId("co-p"),
                    dir: ctx.direction,
                    spans: [{ text: `${ctx.arg}: ${ctx.body}` }],
                  },
                ],
                location: ctx.location,
              },
            ],
          };
        },
        boom() {
          throw new Error("boom error");
        },
        badir() {
          return {
            elements: [{ id: "bad", kind: "unknown" } as never],
          };
        },
        badres() {
          return null as never;
        },
      },
      transformIr(deck: DeckIR) {
        return { deck, diagnostics: [] };
      },
    };
    const throwingTransform: NegarPlugin = {
      id: "tx-throw",
      version: "1.0.0",
      transformIr() {
        throw new Error("tx fail");
      },
    };
    const badTransform: NegarPlugin = {
      id: "tx-bad",
      version: "1.0.0",
      transformIr() {
        return { deck: {} as DeckIR };
      },
    };

    const md = `---
lang: fa
---

## عنوان

::: callout نکته {tone=warn}
متن آزمایشی
:::

::: boom
x
:::

::: badir
x
:::

::: badres
x
:::
`;
    const parsed = parseDeck(md, { file: "p.md", plugins: [okPlugin] });
    expect(
      parsed.slides[0]?.elements.some((el) => el.kind === "text" && el.color === "#B45309"),
    ).toBe(true);
    expect(
      parsed.diagnostics.some(
        (d) => d.code === "NEG-PLUGIN-002" && d.message.includes("boom error"),
      ),
    ).toBe(true);
    expect(
      parsed.diagnostics.filter((d) => d.code === "NEG-PLUGIN-003").length,
    ).toBeGreaterThanOrEqual(2);

    const ir = layoutDeck(parseDeck("# عنوان\n", { file: "t.md" }), { theme: LIGHT });
    const reg = createPluginRegistry([okPlugin, throwingTransform, badTransform]);
    const res = runPluginTransforms(reg, ir);
    expect(
      res.diagnostics.some((d) => d.code === "NEG-PLUGIN-002" && d.message.includes("tx fail")),
    ).toBe(true);
    expect(
      res.diagnostics.some((d) => d.code === "NEG-PLUGIN-003" && d.message.includes("transformIr")),
    ).toBe(true);
  });
});
