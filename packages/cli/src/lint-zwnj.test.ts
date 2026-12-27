import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { lintDeck, lintZwnjOutsideProtected } from "./index.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("lintZwnjOutsideProtected", () => {
  it("flags missing ZWNJ in mi/nemi verbs, plural ها, and comparative تر/ترین while ignoring protected regions", () => {
    const md = [
      "---",
      "title: اسلاید ها می روند",
      "---",
      "",
      "این متن می گوید که الگوریتم های بزرگ تر و ساده ترین روش ها و اسلاید ها خوب هستند.",
      "این متن نمی‌شود و می\u200Cرود را درست نوشته است.",
      "تست `می رفت` و $می رفت$ و https://example.com/می رفت و [لینک](https://example.com/بزرگ تر).",
      "واژگان توقف مثل می و به ها نباید هشدار دهند.",
      "```ts",
      "const msg = 'اسلاید ها می روند';",
      "```",
    ].join("\n");

    const res = lintZwnjOutsideProtected(md, "zwnj.md");
    expect(res.warnings.every((w) => w.code === "NEG-LINT-002" && w.severity === "warning")).toBe(
      true,
    );
    const messages = res.warnings.map((w) => w.message);
    expect(messages.some((m) => m.includes("'می' and 'گوید'"))).toBe(true);
    expect(messages.some((m) => m.includes("'الگوریتم' and 'های'"))).toBe(true);
    expect(messages.some((m) => m.includes("'بزرگ' and 'تر'"))).toBe(true);
    expect(messages.some((m) => m.includes("'ساده' and 'ترین'"))).toBe(true);
    expect(messages.some((m) => m.includes("'روش' and 'ها'"))).toBe(true);
    // Protected regions and stopwords must NOT be flagged.
    expect(res.warnings.filter((w) => w.location.line <= 3)).toHaveLength(0);
    expect(res.warnings.filter((w) => w.location.line === 6)).toHaveLength(0);
    expect(res.warnings.filter((w) => w.location.line === 7)).toHaveLength(0);
    expect(res.warnings.filter((w) => w.location.line === 8)).toHaveLength(0);
    expect(res.warnings.filter((w) => w.location.line >= 9)).toHaveLength(0);

    expect(res.fixedText).toContain("می\u200Cگوید");
    expect(res.fixedText).toContain("الگوریتم\u200Cهای");
    expect(res.fixedText).toContain("بزرگ\u200Cتر");
    expect(res.fixedText).toContain("ساده\u200Cترین");
    expect(res.fixedText).toContain("روش\u200Cها");
    expect(res.fixedText).toContain("اسلایدها");
    expect(res.fixedText).toContain("`می رفت`");
  });

  it("emits NEG-LINT-002 in lintDeck without silently modifying ZWNJ even with --fix", () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-zwnj-"));
    tempDirs.push(dir);
    const file = join(dir, "deck.md");
    const original = "## كلاس\n\nاین مثال می گوید اسلاید ها آماده هستند.\n";
    writeFileSync(file, original, "utf8");

    const lintOnly = lintDeck(file, { fix: false });
    expect(lintOnly.diagnostics.some((d) => d.code === "NEG-LINT-001")).toBe(true);
    expect(lintOnly.diagnostics.some((d) => d.code === "NEG-LINT-002")).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(original);

    const lintFix = lintDeck(file, { fix: true });
    expect(lintFix.fixed).toBe(true);
    expect(lintFix.diagnostics.some((d) => d.code === "NEG-LINT-001")).toBe(false);
    expect(lintFix.diagnostics.some((d) => d.code === "NEG-LINT-002")).toBe(true);
    // Arabic Kaf fixed, ZWNJ untouched (no silent edits).
    expect(readFileSync(file, "utf8")).toBe("## کلاس\n\nاین مثال می گوید اسلاید ها آماده هستند.\n");
  });
});
