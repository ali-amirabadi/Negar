import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Diagnostic, ParsedSlide } from "@negar/core";
import { afterEach, describe, expect, it } from "vitest";
import { collectLocalImageAssets } from "./fs-sandbox.ts";
import { buildDeck } from "./pipeline.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

// Minimal valid baseline JPEG (SOI + SOF0 400x400 + EOI) for JPEG dimension parsing coverage.
const MINIMAL_SQUARE_JPEG = Uint8Array.from([
  0xff,
  0xd8, // SOI
  0xff,
  0xc0, // SOF0
  0x00,
  0x11, // length 17
  0x08, // 8-bit precision
  0x01,
  0x90, // height 400
  0x01,
  0x90, // width 400
  0x03, // 3 components
  0x01,
  0x22,
  0x00,
  0x02,
  0x11,
  0x01,
  0x03,
  0x11,
  0x01,
  0xff,
  0xd9, // EOI
]);

describe("P2-4 CLI full-bleed asset guards and JPEG cover dimensions", () => {
  it("reads JPEG SOF0 dimensions and blocks external full-bleed URLs in fs-sandbox defense-in-depth", () => {
    const root = mkdtempSync(join(tmpdir(), "negar-p24-jpg-"));
    tempDirs.push(root);
    writeFileSync(join(root, "bg.jpg"), MINIMAL_SQUARE_JPEG);

    const diags: Diagnostic[] = [];
    const slides: ParsedSlide[] = [
      {
        id: "slide-1",
        index: 0,
        layout: "full-bleed",
        dir: "rtl",
        elements: [
          {
            id: "img-1",
            kind: "image",
            src: "./bg.jpg",
            alt: "bg",
            location: { line: 1, column: 1, file: "deck.md" },
          },
          {
            id: "img-2",
            kind: "image",
            src: "https://evil.example/bg.png",
            alt: "ext",
            location: { line: 2, column: 1, file: "deck.md" },
          },
        ],
        animations: [],
        location: { line: 1, column: 1, file: "deck.md" },
      },
    ];

    const assets = collectLocalImageAssets(slides, root, diags);
    expect(assets).toHaveLength(1);
    expect(assets[0]?.mimeType).toBe("image/jpeg");
    expect(assets[0]?.widthPx).toBe(400);
    expect(assets[0]?.heightPx).toBe(400);
    expect(diags.some((d) => d.code === "NEG-ASSET-001")).toBe(true);
  });

  it("warns NEG-ASSET-002 on SVG full-bleed PPTX and builds local JPEG full-bleed cleanly", async () => {
    const root = mkdtempSync(join(tmpdir(), "negar-p24-cli-"));
    tempDirs.push(root);
    writeFileSync(
      join(root, "bg.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>',
    );
    writeFileSync(join(root, "bg.jpg"), MINIMAL_SQUARE_JPEG);
    const mdPath = join(root, "deck.md");
    writeFileSync(
      mdPath,
      `---
title: تست CLI
lang: fa
header: "H"
footer: "{{slide}}/{{total}}"
progressBar: true
---

## SVG {layout=full-bleed}

![s](./bg.svg)

متن

---

## JPEG {layout=full-bleed chrome=true}

![j](./bg.jpg)

متن
`,
      "utf8",
    );

    const res = await buildDeck(mdPath, {
      formats: ["pptx", "html"],
      outDir: join(root, "out"),
      noHighlight: true,
    });
    expect(res.hasErrors).toBe(false);
    expect(res.diagnostics.some((d) => d.code === "NEG-ASSET-002")).toBe(true);
    expect(res.outputs).toHaveLength(2);
  });
});
