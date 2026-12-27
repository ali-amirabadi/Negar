import { applyBidiToDeck } from "@negar/bidi";
import { DEFAULT_SLIDE_SIZES, layoutDeck, parseDeck, type ThemeTokens } from "@negar/core";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  buildSlideTimingXml,
  buildTransitionXml,
  DEFAULT_CODE_ADVANCE_RATIO,
  highlightDeckCode,
  renderPptx,
  validateOoxmlBuffer,
} from "./index.ts";

function makeTheme(): ThemeTokens {
  return {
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
      warning: "#D97706",
    },
    typography: {
      persianFont: "Vazirmatn",
      latinFont: "Sora",
      codeFont: "Courier New",
      codeFontAdvanceRatio: DEFAULT_CODE_ADVANCE_RATIO,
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
}

describe("transitions and timing builder", () => {
  it("emits ECMA-376 slide transitions for fade, push, wipe, split, cut, and omits none", () => {
    expect(buildTransitionXml(undefined)).toBe("");
    expect(buildTransitionXml({ type: "none", durationMs: 0 })).toBe("");
    expect(buildTransitionXml({ type: "fade", durationMs: 500 })).toBe(
      '<p:transition spd="med"><p:fade/></p:transition>',
    );
    expect(buildTransitionXml({ type: "cut", durationMs: 200 })).toBe(
      '<p:transition spd="fast"><p:cut/></p:transition>',
    );
    expect(buildTransitionXml({ type: "push", durationMs: 800, direction: "left" })).toBe(
      '<p:transition spd="slow"><p:push dir="l"/></p:transition>',
    );
    expect(buildTransitionXml({ type: "wipe", durationMs: 400, direction: "up" })).toBe(
      '<p:transition spd="med"><p:wipe dir="u"/></p:transition>',
    );
    expect(buildTransitionXml({ type: "split", durationMs: 400, direction: "right" })).toBe(
      '<p:transition spd="med"><p:split orient="vert" dir="out"/></p:transition>',
    );
  });

  it("maps fade (no origin) to plain Fade, fade-up to Float In (presetID 42), and fly to Fly In (presetID 2)", () => {
    const targets = new Map([
      ["a", { spid: 2, kind: "sp" as const }],
      ["b", { spid: 3, kind: "sp" as const }],
      ["c", { spid: 4, kind: "sp" as const }],
      ["d", { spid: 5, kind: "sp" as const }],
    ]);
    const { timingXml, warningIds } = buildSlideTimingXml(
      [
        {
          id: "1",
          targetId: "a",
          effect: "appear",
          trigger: "click",
          delayMs: 0,
          durationMs: 0,
          order: 0,
        },
        {
          id: "2",
          targetId: "b",
          effect: "fade",
          trigger: "click",
          delayMs: 0,
          durationMs: 500,
          order: 1,
        },
        {
          id: "3",
          targetId: "c",
          effect: "fade",
          from: "bottom",
          trigger: "click",
          delayMs: 0,
          durationMs: 600,
          order: 2,
        },
        {
          id: "4",
          targetId: "d",
          effect: "fly",
          from: "right",
          trigger: "click",
          delayMs: 0,
          durationMs: 400,
          order: 3,
        },
        {
          id: "5",
          targetId: "missing",
          effect: "fade",
          trigger: "click",
          delayMs: 0,
          durationMs: 300,
          order: 4,
        },
      ],
      targets,
    );

    expect(warningIds).toEqual(["missing"]);
    expect(timingXml).toContain('presetID="1"');
    expect(timingXml).toContain('presetID="10"');
    // Float In (NOT plain Fade!)
    expect(timingXml).toContain('presetID="42" presetClass="entr" presetSubtype="4"');
    expect(timingXml).toContain("#ppt_y+0.08");
    // Fly In from right (motion left)
    expect(timingXml).toContain('presetID="2" presetClass="entr" presetSubtype="2"');
    expect(timingXml).toContain("1+#ppt_w/2");
  });

  it("handles click, with (same beat + relative delay), and after (new beat after prev end) accurately", () => {
    const targets = new Map([
      ["t1", { spid: 2, kind: "sp" as const }],
      ["t2", { spid: 3, kind: "sp" as const }],
      ["t3", { spid: 4, kind: "sp" as const }],
    ]);
    const { timingXml } = buildSlideTimingXml(
      [
        {
          id: "a1",
          targetId: "t1",
          effect: "fade",
          from: "bottom",
          trigger: "click",
          delayMs: 0,
          durationMs: 500,
          order: 0,
        },
        {
          id: "a2",
          targetId: "t2",
          effect: "fade",
          trigger: "with",
          delayMs: 200,
          durationMs: 600,
          order: 1,
        },
        {
          id: "a3",
          targetId: "t3",
          effect: "fly",
          from: "bottom",
          trigger: "after",
          delayMs: 300,
          durationMs: 400,
          order: 2,
        },
      ],
      targets,
    );

    expect(timingXml).toContain('nodeType="clickEffect"');
    expect(timingXml).toContain('nodeType="withEffect"');
    expect(timingXml).toContain('nodeType="afterEffect"');
    // t2 starts 200ms after click; t2 ends at 800ms -> t3 beat starts at delay="800", effect delay="300", dur="400".
    expect(timingXml).toContain('<p:cond delay="200"/>');
    expect(timingXml).toContain('<p:cond delay="800"/>');
    expect(timingXml).toContain('<p:cond delay="300"/>');
    expect(timingXml).toContain('dur="400"');
    expect(timingXml).toContain('dur="500"');
    expect(timingXml).toContain('dur="600"');
  });

  it("supports autoStart when first animation is with or after", () => {
    const targets = new Map([["t1", { spid: 2, kind: "sp" as const }]]);
    const { timingXml } = buildSlideTimingXml(
      [
        {
          id: "a1",
          targetId: "t1",
          effect: "fade",
          trigger: "after",
          delayMs: 100,
          durationMs: 300,
          order: 0,
        },
      ],
      targets,
    );
    expect(timingXml).toContain('<p:cond evt="onBegin" delay="0">');
    expect(timingXml).toContain('nodeType="afterEffect"');
  });
});

describe("end-to-end bullet builds and grouped code+comment animations", () => {
  it("animates bullets paragraph-by-paragraph via pRg and wraps animated code blocks + Persian comments in <p:grpSp> without bldP on groups", async () => {
    const md = `---
title: آزمون انیمیشن‌ها
lang: fa
transition: fade
---

# آزمون انیمیشن‌ها {.title-slide}

توضیح کوتاه

---

## بولت‌های مرحله‌به‌مرحله {transition=push-left}

- مورد اول (Float In) {anim=fade-up click duration=0.6s}
- مورد دوم (هم‌زمان با اولی، با تأخیر ۰٫۲ ثانیه) {anim=fade with delay=0.2s duration=0.5s}
- مورد سوم (بعد از دومی، با تأخیر ۰٫۳ ثانیه) {anim=fly-left after=0.3s duration=0.4s}
- مورد چهارم (Appear) {anim=appear click}

---

## انیمیشن روی گروه کد و کامنت {transition=wipe-right}

\`\`\`java {anim=fade-up click duration=0.7s highlight="1"}
int mid = (lo + hi) / 2; // محاسبه‌ی میانه
String msg = "سلام"; // توضیح فارسی
\`\`\`
`;
    const ir = layoutDeck(applyBidiToDeck(parseDeck(md, { file: "stop3.md" })), {
      theme: makeTheme(),
    });
    const highlighted = await highlightDeckCode(ir, { themeName: "github-dark" });
    const pptx = renderPptx(highlighted);
    const val = validateOoxmlBuffer(pptx, "stop3.pptx");

    expect(val.errors).toEqual([]);
    expect(val.ok).toBe(true);
    expect(val.stats.slideCount).toBe(3);
    // 2 inner code+comment groups + 1 outer code-block animation group = 3 `<p:grpSp>`
    expect(val.stats.groupShapeCount).toBe(3);
    // 4 animated bullet paragraphs: Float In (3) + Fade (2) + Fly (3) + Appear (1) = 9 `<p:pRg>` behavior targets.
    expect(val.stats.paragraphRangeCount).toBe(9);
    expect(val.stats.clickEffectCount).toBe(3);
    expect(val.stats.withEffectCount).toBe(1);
    expect(val.stats.afterEffectCount).toBe(1);
    expect(val.stats.floatPresetCount).toBe(2);

    const zip = unzipSync(pptx);
    const slide2 = strFromU8(zip["ppt/slides/slide2.xml"] ?? new Uint8Array());
    const slide3 = strFromU8(zip["ppt/slides/slide3.xml"] ?? new Uint8Array());

    // Slide 2: push transition + paragraph-by-paragraph pRg + build="p"
    expect(slide2).toContain('<p:transition spd="med"><p:push dir="l"/></p:transition>');
    expect(slide2).toContain('<p:pRg st="0" end="0"/>');
    expect(slide2).toContain('<p:pRg st="1" end="1"/>');
    expect(slide2).toContain('<p:pRg st="2" end="2"/>');
    expect(slide2).toContain('<p:pRg st="3" end="3"/>');
    expect(slide2).toContain('build="p"');

    // Slide 3: outer CodeBlockGroup targeted by p:spTgt with NO p:bldP on group shape!
    expect(slide3).toContain('<p:transition spd="med"><p:wipe dir="r"/></p:transition>');
    expect(slide3).toContain('name="CodeBlockGroup_');
    expect(slide3).toContain('presetID="42"');
    expect(slide3).not.toContain("<p:bldLst>");

    // Negative test: validator rejects <p:bldP> targeting a <p:grpSp> ID!
    const grpMatch = /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="(\d+)"/.exec(slide3);
    const grpId = grpMatch?.[1];
    expect(grpId).toBeDefined();
    const badSlide3 = slide3.replace(
      "</p:timing>",
      `<p:bldLst><p:bldP spid="${grpId}" grpId="0" animBg="1"/></p:bldLst></p:timing>`,
    );
    const badVal = validateOoxmlBuffer(
      zipSync({ ...zip, "ppt/slides/slide3.xml": strToU8(badSlide3) }),
      "bad-bld-grp.pptx",
    );
    expect(badVal.ok).toBe(false);
    expect(badVal.errors.some((e) => e.includes("must target a <p:sp>"))).toBe(true);
  });
});
