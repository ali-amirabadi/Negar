import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Diagnostic } from "@negar/core";
import { afterEach, describe, expect, it } from "vitest";
import { buildDeck, collectLogoAsset } from "./index.ts";

const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("@negar/cli logo sandboxing and SVG warning", () => {
  it("loads local PNG/SVG logos safely and blocks traversal, remote URLs, and invalid formats", () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-logo-"));
    tempDirs.push(dir);
    mkdirSync(join(dir, "assets"), { recursive: true });
    writeFileSync(join(dir, "assets", "ok.png"), TINY_PNG);
    writeFileSync(
      join(dir, "assets", "ok.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"></svg>',
      "utf8",
    );
    writeFileSync(join(dir, "assets", "bad.txt"), "not an image", "utf8");

    const diags: Diagnostic[] = [];
    const png = collectLogoAsset("./assets/ok.png", dir, diags, "deck.md");
    expect(png?.mimeType).toBe("image/png");
    expect(png?.widthPx).toBe(1);
    const svg = collectLogoAsset("./assets/ok.svg", dir, diags, "deck.md");
    expect(svg?.mimeType).toBe("image/svg+xml");
    expect(svg?.widthPx).toBe(120);
    expect(svg?.heightPx).toBe(40);
    expect(diags).toHaveLength(0);

    collectLogoAsset("https://example.invalid/logo.png", dir, diags, "deck.md");
    collectLogoAsset("../escape.png", dir, diags, "deck.md");
    collectLogoAsset("./missing.png", dir, diags, "deck.md");
    collectLogoAsset("./assets/bad.txt", dir, diags, "deck.md");
    expect(diags.filter((d) => d.code === "NEG-ASSET-001")).toHaveLength(4);
  });

  it("emits NEG-ASSET-002 warning when SVG logo is compiled to PPTX while HTML builds cleanly", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-svg-logo-"));
    tempDirs.push(dir);
    writeFileSync(
      join(dir, "logo.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="30"></svg>',
      "utf8",
    );
    const deckPath = join(dir, "deck.md");
    writeFileSync(
      deckPath,
      "---\nheader: Test\nlogo: ./logo.svg\nprogressBar: true\n---\n\n## Slide 1\n",
      "utf8",
    );

    const res = await buildDeck(deckPath, { formats: ["pptx", "html"], noHighlight: true });
    expect(res.hasErrors).toBe(false);
    expect(res.diagnostics.some((d) => d.code === "NEG-ASSET-002")).toBe(true);
  });
});
