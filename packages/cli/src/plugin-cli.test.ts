import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { validateOoxmlBuffer } from "@negar/pptx";
import { describe, expect, it } from "vitest";
import { buildDeck, createSandboxedDeckFileReader, loadPluginsFromPaths } from "./index.ts";

describe("CLI Plugin API security & sample plugin (P3-4.3, ADR-0004)", () => {
  it("never loads or executes a plugin declared in .md frontmatter and emits NEG-PLUGIN-001", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-plugin-sec-"));
    try {
      const sentinel = join(dir, "PWNED.txt");
      const evilPlugin = join(dir, "evil.mjs");
      writeFileSync(
        evilPlugin,
        `import { writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(sentinel)}, "executed");
export default { id: "evil", version: "1.0.0", directives: {} };
`,
        "utf8",
      );
      const mdPath = join(dir, "untrusted.md");
      writeFileSync(
        mdPath,
        `---
lang: fa
plugins:
  - ./evil.mjs
---

# ارائه‌ی نامطمئن
`,
        "utf8",
      );
      const res = await buildDeck(mdPath, { formats: ["pptx", "html"], noHighlight: true });
      expect(res.hasErrors).toBe(false);
      expect(existsSync(sentinel)).toBe(false);
      expect(res.diagnostics.some((d) => d.code === "NEG-PLUGIN-001")).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads the explicit sample badge plugin and renders ::: badge to both PPTX and HTML", async () => {
    const dir = mkdtempSync(join(tmpdir(), "negar-plugin-ok-"));
    try {
      const samplePlugin = resolve("examples/plugins/badge-plugin.mjs");
      const mdPath = join(dir, "deck.md");
      writeFileSync(
        mdPath,
        `---
lang: fa
---

## اسلاید افزونه

::: badge {tone=accent}
نکته‌ی کلیدی برای امتحان
:::
`,
        "utf8",
      );
      const res = await buildDeck(mdPath, {
        formats: ["pptx", "html"],
        pluginPaths: [samplePlugin],
        noHighlight: true,
      });
      expect(res.hasErrors).toBe(false);
      const pptxOut = res.outputs.find((o) => o.format === "pptx");
      const htmlOut = res.outputs.find((o) => o.format === "html");
      expect(pptxOut && existsSync(pptxOut.path)).toBe(true);
      expect(htmlOut && existsSync(htmlOut.path)).toBe(true);
      if (htmlOut) {
        const html = readFileSync(htmlOut.path, "utf8");
        expect(html).toContain("نکته‌ی کلیدی برای امتحان");
      }
      if (pptxOut) {
        const validation = validateOoxmlBuffer(readFileSync(pptxOut.path), "deck.pptx");
        expect(validation.ok, validation.errors.join("\n")).toBe(true);
      }

      // Verify sandboxed file reader allows local files and blocks traversal
      const inside = join(dir, "data.txt");
      writeFileSync(inside, "ok", "utf8");
      const reader = createSandboxedDeckFileReader(dir);
      expect(new TextDecoder().decode(reader("./data.txt") ?? new Uint8Array())).toBe("ok");
      expect(reader("../outside.txt")).toBeNull();

      // Verify missing plugin yields NEG-PLUGIN-002
      const missing = await loadPluginsFromPaths(["./does-not-exist-plugin.mjs"], dir);
      expect(missing.diagnostics[0]?.code).toBe("NEG-PLUGIN-002");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
