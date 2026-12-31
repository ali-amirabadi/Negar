import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDeck, runDoctor } from "../packages/cli/src/index.ts";

const SKILL_DIR = resolve("skills/negar-slides");
const SAMPLE_DECKS = ["lecture-rtls.md", "thesis-defense.md", "diagram-memory-handout.md"] as const;

describe("Agent Skill: skills/negar-slides (P3-4.4)", () => {
  it("contains valid SKILL.md frontmatter and referenced docs/scripts", () => {
    const skillMd = readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8");
    expect(skillMd).toMatch(/^---\r?\nname:\s*negar-slides\r?\n/);
    expect(skillMd).toMatch(/description:\s*.+/);
    expect(existsSync(join(SKILL_DIR, "references/syntax.md"))).toBe(true);
    expect(existsSync(join(SKILL_DIR, "references/design-rules.md"))).toBe(true);
    expect(existsSync(join(SKILL_DIR, "scripts/validate-deck.mjs"))).toBe(true);
  });

  it("contains no escaped \\u200c sequences or double-escaped LaTeX math commands in skill markdown", () => {
    const mdFiles = [
      join(SKILL_DIR, "SKILL.md"),
      join(SKILL_DIR, "references/syntax.md"),
      join(SKILL_DIR, "references/design-rules.md"),
      ...SAMPLE_DECKS.map((file) => join(SKILL_DIR, "examples", file)),
    ];
    for (const file of mdFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, `${file} contains literal \\u200c`).not.toMatch(/\\u200[cCdD]/);
      expect(content, `${file} contains double-escaped LaTeX command`).not.toMatch(
        /\\\\(?:sum|frac|int|lim|sqrt|alpha|beta|gamma|theta|sigma|omega|log|min|max|text)\b/,
      );
    }
    const syntaxMd = readFileSync(join(SKILL_DIR, "references/syntax.md"), "utf8");
    expect(syntaxMd).toContain("callout=");
    expect(syntaxMd).toMatch(/callout="[^"]+\|[^"]+"/);
    expect(readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8")).toContain("pnpm build");
  });

  it("compiles all sample skill decks cleanly to PPTX and HTML without errors", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "negar-skill-decks-"));
    try {
      for (const file of SAMPLE_DECKS) {
        const deckPath = join(SKILL_DIR, "examples", file);
        const res = await buildDeck(deckPath, {
          outDir,
          formats: ["pptx", "html"],
          noHighlight: true,
        });
        expect(
          res.hasErrors,
          `${file}: ${res.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n")}`,
        ).toBe(false);
        expect(res.outputs.some((o) => o.format === "pptx")).toBe(true);
        expect(res.outputs.some((o) => o.format === "html")).toBe(true);
        expect(res.diagnostics.some((d) => d.code === "NEG-PLUGIN-001")).toBe(false);

        const health = runDoctor(deckPath);
        expect(health.ok, `${file} doctor failed`).toBe(true);
        expect(health.slideStats.length).toBeGreaterThanOrEqual(3);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
