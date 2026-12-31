import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

import { validateOoxmlBuffer } from "@negar/pptx";
import { listTemplates } from "@negar/themes";
import { afterEach, describe, expect, it } from "vitest";
import { buildDeck, findExternalResourceUrls, lintDeck, scaffoldNewDeck } from "./index.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("P2-5 Iranian academic template pack", () => {
  it("scaffolds, lints, and compiles every built-in template with zero errors and zero warnings", async () => {
    const root = mkdtempSync(join(tmpdir(), "negar-tpl-all-"));
    tempDirs.push(root);

    for (const tpl of listTemplates()) {
      const dir = join(root, tpl.id);
      const outDir = join(root, `${tpl.id}-out`);
      const scaffold = scaffoldNewDeck(dir, tpl.id);
      expect(scaffold.ok).toBe(true);
      expect(scaffold.templateId).toBe(tpl.id);
      const mdPath = scaffold.path ?? "";
      expect(existsSync(mdPath)).toBe(true);

      const lint = lintDeck(mdPath);
      expect(lint.hasErrors, `${tpl.id} lint errors: ${JSON.stringify(lint.diagnostics)}`).toBe(
        false,
      );
      expect(
        lint.diagnostics,
        `${tpl.id} lint warnings: ${JSON.stringify(lint.diagnostics)}`,
      ).toEqual([]);

      const built = await buildDeck(mdPath, {
        formats: ["pptx", "html"],
        outDir,
        noHighlight: true,
      });
      expect(built.hasErrors, `${tpl.id} build errors: ${JSON.stringify(built.diagnostics)}`).toBe(
        false,
      );
      expect(
        built.diagnostics,
        `${tpl.id} build warnings: ${JSON.stringify(built.diagnostics)}`,
      ).toEqual([]);

      const pptxPath = built.outputs.find((o) => o.format === "pptx")?.path ?? "";
      const htmlPath = built.outputs.find((o) => o.format === "html")?.path ?? "";
      const ooxml = validateOoxmlBuffer(readFileSync(pptxPath), `${tpl.id}.pptx`);
      expect(ooxml.errors, `${tpl.id} OOXML errors`).toEqual([]);
      expect(ooxml.ok).toBe(true);
      const html = readFileSync(htmlPath, "utf8");
      expect(findExternalResourceUrls(html), `${tpl.id} external URLs`).toEqual([]);
    }

    // Unknown template fails explicitly instead of silently falling back to default.
    const bad = scaffoldNewDeck(join(root, "bad-tpl"), "unknown-template");
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain("thesis-defense");
  }, 30_000);

  it("lists all academic templates via async CLI subprocess", async () => {
    const cliEntry = resolve(process.cwd(), "packages/cli/dist/cli.js");
    if (!existsSync(cliEntry)) return;

    const { stdout } = await execFileAsync(process.execPath, [cliEntry, "new", "--list"], {
      encoding: "utf8",
      timeout: 25_000,
      windowsHide: true,
    });
    expect(stdout).toContain("thesis-defense");
    expect(stdout).toContain("paper-presentation");
    expect(stdout).toContain("lab-report");
  }, 30_000);
});
