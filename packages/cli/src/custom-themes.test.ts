import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDeck } from "./index.ts";

describe("P3-4.1 custom data-only themes (YAML/JSON, sandbox, contrast)", () => {
  it("builds PPTX and HTML with a valid YAML theme extending negar-light", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-custom-theme-"));
    try {
      writeFileSync(
        join(dir, "uni.yaml"),
        `extends: negar-light
id: uni-theme
name: University Theme
colors:
  primary: "#0F766E"
  accent: "#B45309"
typography:
  titleSizePt: 40
`,
        "utf8",
      );
      const deckPath = join(dir, "deck.md");
      writeFileSync(
        deckPath,
        `---
title: Custom Theme Test
lang: fa
theme: ./uni.yaml
---

# عنوان با قالب سفارشی

متن نمونه روی پس‌زمینه‌ی روشن.
`,
        "utf8",
      );

      const res = await buildDeck(deckPath, {
        outDir: join(dir, "out"),
        formats: ["pptx", "html"],
      });
      expect(res.hasErrors, res.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n")).toBe(
        false,
      );
      const htmlPath = res.outputs.find((o) => o.format === "html")?.path ?? "";
      const html = readFileSync(htmlPath, "utf8");
      expect(html).toContain("--primary:#0F766E");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports JSON themes, emits NEG-THEME-003 on poor contrast, and blocks traversal/invalid schemas", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-theme-sec-"));
    try {
      writeFileSync(
        join(dir, "low-contrast.json"),
        JSON.stringify({
          extends: "negar-light",
          id: "low-contrast",
          colors: { inkMuted: "#E5E7EB", ink: "#FFFFFF", background: "#FAF7F2" },
        }),
        "utf8",
      );
      const deckLow = join(dir, "low.md");
      writeFileSync(deckLow, "---\ntheme: ./low-contrast.json\n---\n# Hi\n", "utf8");
      const lowRes = await buildDeck(deckLow, { outDir: join(dir, "out1"), formats: ["html"] });
      expect(lowRes.hasErrors).toBe(true);
      expect(
        lowRes.diagnostics.some((d) => d.code === "NEG-THEME-003" && d.severity === "error"),
      ).toBe(true);
      expect(
        lowRes.diagnostics.some((d) => d.code === "NEG-THEME-003" && d.severity === "warning"),
      ).toBe(true);

      // Traversal blocked
      const deckTrav = join(dir, "trav.md");
      writeFileSync(deckTrav, "---\ntheme: ../outside.yaml\n---\n# Hi\n", "utf8");
      const travRes = await buildDeck(deckTrav, { outDir: join(dir, "out2"), formats: ["html"] });
      expect(travRes.hasErrors).toBe(true);
      expect(travRes.diagnostics.some((d) => d.code === "NEG-THEME-001")).toBe(true);

      // Unsupported extension blocked
      const deckJs = join(dir, "evil.md");
      writeFileSync(deckJs, "---\ntheme: ./theme.js\n---\n# Hi\n", "utf8");
      const jsRes = await buildDeck(deckJs, { outDir: join(dir, "out3"), formats: ["html"] });
      expect(jsRes.hasErrors).toBe(true);
      expect(jsRes.diagnostics.some((d) => d.code === "NEG-THEME-001")).toBe(true);

      // Invalid schema / prototype pollution / unknown extends rejected cleanly
      writeFileSync(
        join(dir, "bad.yaml"),
        `extends: negar-light\nid: NOT_KEBAB\ncolors:\n  ink: not-a-color\n`,
        "utf8",
      );
      const deckBad = join(dir, "bad.md");
      writeFileSync(deckBad, "---\ntheme: ./bad.yaml\n---\n# Hi\n", "utf8");
      const badRes = await buildDeck(deckBad, { outDir: join(dir, "out4"), formats: ["html"] });
      expect(badRes.hasErrors).toBe(true);
      expect(badRes.diagnostics.some((d) => d.code === "NEG-THEME-001")).toBe(true);

      // Unknown extends + bad JSON + prototype pollution key
      writeFileSync(
        join(dir, "bad-ext.json"),
        JSON.stringify({ extends: "missing-base", id: "x" }),
        "utf8",
      );
      const deckExt = join(dir, "ext.md");
      writeFileSync(deckExt, "---\ntheme: ./bad-ext.json\n---\n# Hi\n", "utf8");
      expect(
        (await buildDeck(deckExt, { outDir: join(dir, "out5"), formats: ["html"] })).hasErrors,
      ).toBe(true);

      writeFileSync(join(dir, "proto.json"), '{"__proto__":{"polluted":true}}', "utf8");
      const deckProto = join(dir, "proto.md");
      writeFileSync(deckProto, "---\ntheme: ./proto.json\n---\n# Hi\n", "utf8");
      expect(
        (await buildDeck(deckProto, { outDir: join(dir, "out6"), formats: ["html"] })).hasErrors,
      ).toBe(true);

      writeFileSync(join(dir, "broken.json"), "{invalid", "utf8");
      const deckBroken = join(dir, "broken.md");
      writeFileSync(deckBroken, "---\ntheme: ./broken.json\n---\n# Hi\n", "utf8");
      expect(
        (await buildDeck(deckBroken, { outDir: join(dir, "out7"), formats: ["html"] })).hasErrors,
      ).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
