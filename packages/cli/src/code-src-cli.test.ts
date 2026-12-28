import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDeck } from "./index.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("P3-1b CLI sandboxed code from file", () => {
  it("builds PPTX & HTML from a sliced source file inside a Persian/spaced deck root and blocks ../ escape", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-src-"));
    tempDirs.push(dir);
    const deckDir = join(dir, "درس معماری");
    mkdirSync(deckDir, { recursive: true });
    writeFileSync(
      join(deckDir, "pipeline.c"),
      "// line 1\nint a = 1;\nint b = 2; // جمع\nint c = a + b;\n// line 5\n",
      "utf8",
    );
    const mdPath = join(deckDir, "slides.md");
    writeFileSync(
      mdPath,
      '---\ntitle: تست کد از فایل\nlang: fa\n---\n\n## کد\n\n```c {src="./pipeline.c" lines=2-4}\n```\n',
      "utf8",
    );
    const built = await buildDeck(mdPath, { formats: ["pptx", "html"], outDir: deckDir });
    expect(built.hasErrors).toBe(false);
    expect(built.outputs).toHaveLength(2);

    const badMd = join(deckDir, "bad.md");
    writeFileSync(badMd, '```c {src="../outside.c" lines=1-2}\n```\n', "utf8");
    const badBuilt = await buildDeck(badMd, { formats: ["pptx"], outDir: deckDir });
    expect(badBuilt.hasErrors).toBe(true);
    expect(badBuilt.diagnostics.some((d) => d.code === "NEG-ASSET-001")).toBe(true);
  });
});
