import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { validateOoxmlBuffer } from "@negar/pptx";
import { describe, expect, it } from "vitest";
import {
  buildDeck,
  buildOptionsFromCliFlags,
  createSandboxedDeckFileReader,
  loadPluginsFromPaths,
} from "./index.ts";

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

  it("forwards --plugin through shared CLI option mapping and negar watch rebuilds", async () => {
    const samplePlugin = resolve("examples/plugins/badge-plugin.mjs");
    const mapped = buildOptionsFromCliFlags(["pptx", "html"], "handout", {
      out: "out/watch",
      theme: "negar-dark",
      highlight: false,
      pdfSteps: true,
      plugin: [samplePlugin],
    });
    expect(mapped).toEqual({
      formats: ["pptx", "html"],
      outDir: "out/watch",
      themeId: "negar-dark",
      noHighlight: true,
      pdfSteps: true,
      mode: "handout",
      pluginPaths: [samplePlugin],
    });
    const noPlugins = buildOptionsFromCliFlags(["html"], "slide", { plugin: [] });
    expect(noPlugins.pluginPaths).toBeUndefined();

    const cliEntry = resolve(process.cwd(), "packages/cli/dist/cli.js");
    if (!existsSync(cliEntry)) return;

    const dir = mkdtempSync(join(tmpdir(), "negar-watch-plugin-"));
    const outDir = join(dir, "out");
    const mdPath = join(dir, "deck.md");
    const renderMd = (text: string): string =>
      `---\nlang: fa\n---\n\n## اسلاید\n\n::: badge {tone=accent}\n${text}\n:::\n`;
    writeFileSync(mdPath, renderMd("نکته‌ی اولیه"), "utf8");

    const child = spawn(
      process.execPath,
      [
        cliEntry,
        "watch",
        mdPath,
        "--to",
        "html",
        "--out",
        outDir,
        "--plugin",
        samplePlugin,
        "--no-highlight",
      ],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
    );

    const waitForOutput = (matcher: string, timeoutMs = 15_000): Promise<void> =>
      new Promise((res, rej) => {
        let output = "";
        const timer = setTimeout(() => {
          cleanup();
          rej(new Error(`Timed out waiting for '${matcher}'. Captured output:\n${output}`));
        }, timeoutMs);
        const onData = (chunk: Buffer): void => {
          output += chunk.toString("utf8");
          if (output.includes(matcher)) {
            cleanup();
            res();
          }
        };
        const onExit = (code: number | null): void => {
          cleanup();
          rej(new Error(`watch exited early (code=${code}). Output:\n${output}`));
        };
        const cleanup = (): void => {
          clearTimeout(timer);
          child.stdout.off("data", onData);
          child.stderr.off("data", onData);
          child.off("exit", onExit);
        };
        child.stdout.on("data", onData);
        child.stderr.on("data", onData);
        child.on("exit", onExit);
      });

    try {
      await waitForOutput("[watch] Watching ");
      const htmlPath = join(outDir, "deck.html");
      expect(existsSync(htmlPath)).toBe(true);
      expect(readFileSync(htmlPath, "utf8")).toContain("نکته‌ی اولیه");

      const rebuildPromise = waitForOutput("[watch] Built HTML:");
      writeFileSync(mdPath, renderMd("نکته‌ی به‌روزشده"), "utf8");
      await rebuildPromise;
      expect(readFileSync(htmlPath, "utf8")).toContain("نکته‌ی به‌روزشده");
    } finally {
      child.kill();
      await new Promise<void>((res) => {
        if (child.exitCode !== null || child.killed) {
          res();
          return;
        }
        child.once("exit", () => res());
        setTimeout(res, 1000);
      });
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
