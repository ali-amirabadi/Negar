import PptxGenJSModule from "pptxgenjs";
import type PptxGenJSType from "pptxgenjs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

// pptxgenjs@4.0.1 CJS/ESM interop under NodeNext types: resolve constructor cleanly.
const PptxGenJS = (
  typeof PptxGenJSModule === "function"
    ? PptxGenJSModule
    : (PptxGenJSModule as unknown as { default: typeof PptxGenJSType.default }).default
) as unknown as new () => PptxGenJSType.default;
import { buildClickTimingXml, buildFadeTransitionXml } from "./ooxml-timing.ts";
import {
  COLORS,
  FONTS,
  SLIDE1_BULLETS,
  SLIDE1_PARAGRAPHS,
  SLIDE1_SUBTITLE,
  SLIDE1_TITLE,
  SLIDE2_CAPTION,
  SLIDE2_TITLE,
  SLIDE3_BOX1,
  SLIDE3_BOX2,
  SLIDE3_SUBTITLE,
  SLIDE3_TITLE,
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  fixedZipDate,
  type StyledCodeRun,
} from "./shared.ts";

function findShapeIdByName(slideXml: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = slideXml.match(new RegExp(`<p:cNvPr\\s+id="(\\d+)"\\s+name="${escaped}"`));
  if (!match?.[1]) {
    throw new Error(`Could not locate shape id for objectName="${name}" in PptxGenJS slide XML`);
  }
  return match[1];
}

function patchPersianRuns(slideXml: string): string {
  // Ensure complex-script font and fa-IR language are present on Persian text runs.
  return slideXml.replace(/<a:rPr\b([^>]*)>([\s\S]*?)<\/a:rPr>/g, (full, attrs: string, inner: string) => {
    const hasCodeFont = inner.includes(`typeface="${FONTS.code}"`);
    const nextAttrs =
      !hasCodeFont && !/lang="/.test(attrs)
        ? `${attrs} lang="fa-IR"`
        : !hasCodeFont
          ? attrs.replace(/lang="[^"]*"/, 'lang="fa-IR"')
          : attrs;
    const hasCs = /<a:cs\b/.test(inner);
    const nextInner = hasCs
      ? inner
      : `${inner}<a:cs typeface="${FONTS.persian}"/>`;
    return `<a:rPr${nextAttrs}>${nextInner}</a:rPr>`;
  });
}

export async function buildPptxGenJsPptx(codeLines: StyledCodeRun[][]): Promise<Uint8Array> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "WIDE_16_9", width: SLIDE_WIDTH_IN, height: SLIDE_HEIGHT_IN });
  pptx.layout = "WIDE_16_9";
  pptx.rtlMode = true;
  pptx.author = "Negar Phase 0 Spike";
  pptx.title = "Negar Approach A (PptxGenJS + post-process)";

  // Slide 1: BiDi comparison
  const s1 = pptx.addSlide();
  s1.background = { color: COLORS.paper };
  s1.addShape("rect", { x: 0, y: 0, w: SLIDE_WIDTH_IN, h: 0.1, fill: { color: COLORS.violet }, line: { type: "none" } });
  s1.addText(SLIDE1_TITLE, {
    x: 0.7, y: 0.4, w: 11.933, h: 0.75,
    fontFace: FONTS.persian, fontSize: 26, bold: true, color: COLORS.ink,
    align: "right", rtlMode: true, lang: "fa-IR", margin: 6,
  });
  s1.addText(SLIDE1_SUBTITLE, {
    x: 0.7, y: 1.15, w: 11.933, h: 0.55,
    fontFace: FONTS.persian, fontSize: 13, color: COLORS.muted,
    align: "right", rtlMode: true, lang: "fa-IR", margin: 6,
  });

  SLIDE1_PARAGRAPHS.forEach((p, idx) => {
    const accent = idx === 0 ? COLORS.saffron : idx === 1 ? COLORS.turquoise : COLORS.violet;
    const y = 1.85 + idx * 1.15;
    s1.addShape("roundRect", {
      x: 0.7, y, w: 11.933, h: 1.0,
      rectRadius: 0.08, fill: { color: COLORS.white },
      line: { color: accent, width: 1.5 },
    });
    s1.addText(
      [
        { text: p.label, options: { fontFace: FONTS.persian, fontSize: 12, bold: true, color: accent, breakLine: true, rtlMode: true, lang: "fa-IR" } },
        { text: p.text, options: { fontFace: FONTS.persian, fontSize: 15, color: COLORS.ink, rtlMode: true, lang: "fa-IR" } },
      ],
      { x: 0.85, y: y + 0.06, w: 11.633, h: 0.88, align: "right", valign: "middle", rtlMode: true, lang: "fa-IR" },
    );
  });

  s1.addShape("roundRect", {
    x: 0.7, y: 5.4, w: 11.933, h: 1.6,
    rectRadius: 0.08, fill: { color: "F3F0FF" },
    line: { color: COLORS.borderLight, width: 1 },
  });
  s1.addText(
    SLIDE1_BULLETS.map((b) => ({
      text: b,
      options: { bullet: true, breakLine: true, fontFace: FONTS.persian, fontSize: 14, color: COLORS.slate, rtlMode: true, lang: "fa-IR" },
    })),
    { x: 0.85, y: 5.5, w: 11.633, h: 1.4, align: "right", valign: "middle", rtlMode: true, lang: "fa-IR" },
  );

  // Slide 2: Highlighted LTR code block
  const s2 = pptx.addSlide();
  s2.background = { color: COLORS.night };
  s2.addShape("rect", { x: 0, y: 0, w: SLIDE_WIDTH_IN, h: 0.1, fill: { color: COLORS.turquoise }, line: { type: "none" } });
  s2.addText(SLIDE2_TITLE, {
    x: 0.7, y: 0.45, w: 11.933, h: 0.75,
    fontFace: FONTS.persian, fontSize: 25, bold: true, color: COLORS.paper,
    align: "right", rtlMode: true, lang: "fa-IR",
  });
  s2.addText(SLIDE2_CAPTION, {
    x: 0.7, y: 1.2, w: 11.933, h: 0.5,
    fontFace: FONTS.persian, fontSize: 13, color: COLORS.turquoise,
    align: "right", rtlMode: true, lang: "fa-IR",
  });
  s2.addShape("roundRect", {
    x: 0.8, y: 1.95, w: 11.733, h: 4.3,
    rectRadius: 0.08, fill: { color: COLORS.ink },
    line: { color: COLORS.violet, width: 1.5 },
  });
  const codeTextProps = codeLines.flatMap((line, lineIdx) => {
    const runs = line.map((r) => ({
      text: r.text,
      options: {
        fontFace: r.isRtl ? FONTS.persian : FONTS.code,
        fontSize: 17,
        color: r.color,
        bold: r.bold,
        italic: r.italic,
        lang: r.isRtl ? "fa-IR" : "en-US",
        rtlMode: false,
      },
    }));
    if (lineIdx < codeLines.length - 1) {
      runs.push({ text: "\n", options: { fontFace: FONTS.code, fontSize: 17, color: COLORS.codeText, bold: false, italic: false, lang: "en-US", rtlMode: false } });
    }
    return runs;
  });
  s2.addText(codeTextProps, {
    x: 1.15, y: 2.2, w: 11.033, h: 3.8,
    align: "left", valign: "middle", rtlMode: false, lineSpacingMultiple: 1.3,
  });

  // Slide 3: Transition + two on-click animations (injected via post-processing)
  const s3 = pptx.addSlide();
  s3.background = { color: COLORS.paper };
  s3.addShape("rect", { x: 0, y: 0, w: SLIDE_WIDTH_IN, h: 0.1, fill: { color: COLORS.saffron }, line: { type: "none" } });
  s3.addText(SLIDE3_TITLE, {
    x: 0.7, y: 0.5, w: 11.933, h: 0.8,
    fontFace: FONTS.persian, fontSize: 26, bold: true, color: COLORS.ink,
    align: "right", rtlMode: true, lang: "fa-IR",
  });
  s3.addText(SLIDE3_SUBTITLE, {
    x: 0.7, y: 1.35, w: 11.933, h: 0.6,
    fontFace: FONTS.persian, fontSize: 14, color: COLORS.muted,
    align: "right", rtlMode: true, lang: "fa-IR",
  });
  s3.addText(SLIDE3_BOX1, {
    objectName: "AnimBox1Fade",
    shape: "roundRect",
    x: 1.5, y: 2.5, w: 10.333, h: 1.3,
    rectRadius: 0.08, fill: { color: COLORS.violet },
    fontFace: FONTS.persian, fontSize: 20, bold: true, color: COLORS.white,
    align: "center", valign: "middle", rtlMode: true, lang: "fa-IR",
  });
  s3.addText(SLIDE3_BOX2, {
    objectName: "AnimBox2FlyBottom",
    shape: "roundRect",
    x: 1.5, y: 4.3, w: 10.333, h: 1.3,
    rectRadius: 0.08, fill: { color: COLORS.turquoise },
    fontFace: FONTS.persian, fontSize: 20, bold: true, color: COLORS.ink,
    align: "center", valign: "middle", rtlMode: true, lang: "fa-IR",
  });

  // Produce raw buffer then post-process OOXML with fflate
  const raw = await pptx.write({ outputType: "uint8array" });
  const zipData = raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
  const entries = unzipSync(zipData);

  for (const name of ["ppt/slides/slide1.xml", "ppt/slides/slide2.xml", "ppt/slides/slide3.xml"]) {
    const rawSlide = entries[name];
    if (!rawSlide) continue;
    let xml = patchPersianRuns(strFromU8(rawSlide));
    if (name === "ppt/slides/slide3.xml") {
      const spid1 = findShapeIdByName(xml, "AnimBox1Fade");
      const spid2 = findShapeIdByName(xml, "AnimBox2FlyBottom");
      const inject =
        buildFadeTransitionXml("med") +
        buildClickTimingXml([
          { kind: "fade", spid: spid1, durationMs: 500 },
          { kind: "flyBottom", spid: spid2, durationMs: 600 },
        ]);
      xml = xml.replace("</p:sld>", `${inject}</p:sld>`);
    }
    entries[name] = strToU8(xml);
  }

  // Deterministic re-zip
  const ordered: Record<string, Uint8Array> = {};
  for (const k of Object.keys(entries).sort()) {
    const v = entries[k];
    if (v) ordered[k] = v;
  }
  return zipSync(ordered, { level: 6, mtime: fixedZipDate() });
}
