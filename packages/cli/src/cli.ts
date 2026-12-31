#!/usr/bin/env node
import { readFileSync, watch } from "node:fs";
import { dirname, resolve } from "node:path";
import type { OutputMode } from "@negar/core";
import { listTemplates } from "@negar/themes";
import { Command } from "commander";
import { type DoctorOptions, runDoctor } from "./doctor.ts";
import {
  buildDeck,
  formatDiagnostic,
  lintDeck,
  parseFormatsFlag,
  scaffoldNewDeck,
} from "./pipeline.ts";
import { DEFAULT_VERIFY_TIMEOUT_MS, DEFAULT_VERIFY_WIDTH_PX, verifyPptx } from "./verify.ts";

const pkgJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version?: string;
};

function collectPluginPath(value: string, prev: string[]): string[] {
  return [...prev, value];
}

const program = new Command();

program
  .name("negar")
  .description("Persian-first Markdown presentation compiler (PPTX & offline HTML)")
  .version(pkgJson.version ?? "0.1.0");

program
  .command("build")
  .description("Compile a Markdown deck to PPTX, offline single-file HTML, and/or PDF")
  .argument("<input>", "Path to the entry Markdown file")
  .option("--to <formats>", "Comma-separated output formats (pptx,html,pdf)", "pptx,html")
  .option("-o, --out <dir>", "Output directory (defaults to input directory)")
  .option("-t, --theme <id>", "Override theme ID (negar-light, negar-dark)")
  .option("--no-highlight", "Skip Shiki syntax highlighting")
  .option("--pdf-steps", "Export one PDF page per animation click step")
  .option("--mode <mode>", "Content filter mode (slide or handout)", "slide")
  .option(
    "--plugin <path>",
    "Explicitly load a trusted local Negar plugin module (repeatable)",
    collectPluginPath,
    [],
  )
  .action(
    async (
      input: string,
      opts: {
        to?: string;
        out?: string;
        theme?: string;
        highlight?: boolean;
        pdfSteps?: boolean;
        mode?: string;
        plugin?: string[];
      },
    ) => {
      const formats = parseFormatsFlag(opts.to);
      if (!formats) {
        console.error(
          `Invalid --to value '${opts.to ?? ""}'. Expected comma-separated values from: pptx, html, pdf.`,
        );
        process.exitCode = 1;
        return;
      }
      const modeRaw = (opts.mode ?? "slide").trim().toLowerCase();
      if (modeRaw !== "slide" && modeRaw !== "handout") {
        console.error(`Invalid --mode value '${opts.mode ?? ""}'. Expected 'slide' or 'handout'.`);
        process.exitCode = 1;
        return;
      }
      const mode: OutputMode = modeRaw;
      const result = await buildDeck(input, {
        formats,
        ...(opts.out !== undefined ? { outDir: opts.out } : {}),
        ...(opts.theme !== undefined ? { themeId: opts.theme } : {}),
        noHighlight: opts.highlight === false,
        pdfSteps: opts.pdfSteps === true,
        mode,
        ...(opts.plugin && opts.plugin.length > 0 ? { pluginPaths: opts.plugin } : {}),
      });
      for (const diag of result.diagnostics) {
        const line = formatDiagnostic(diag);
        if (diag.severity === "error") console.error(line);
        else console.warn(line);
      }
      if (result.hasErrors) {
        process.exitCode = 1;
        return;
      }
      for (const out of result.outputs) {
        console.log(`Built ${out.format.toUpperCase()}: ${out.path} (${out.bytes} B)`);
      }
      console.log(`Done in ${result.elapsedMs} ms.`);
    },
  );

program
  .command("watch")
  .description("Watch a Markdown deck directory and rebuild automatically on save")
  .argument("<input>", "Path to the entry Markdown file")
  .option("--to <formats>", "Comma-separated output formats (pptx,html,pdf)", "pptx,html")
  .option("-o, --out <dir>", "Output directory (defaults to input directory)")
  .option("-t, --theme <id>", "Override theme ID (negar-light, negar-dark)")
  .option("--no-highlight", "Skip Shiki syntax highlighting")
  .option("--pdf-steps", "Export one PDF page per animation click step")
  .option("--mode <mode>", "Content filter mode (slide or handout)", "slide")
  .option(
    "--plugin <path>",
    "Explicitly load a trusted local Negar plugin module (repeatable)",
    collectPluginPath,
    [],
  )
  .action(
    async (
      input: string,
      opts: {
        to?: string;
        out?: string;
        theme?: string;
        highlight?: boolean;
        pdfSteps?: boolean;
        mode?: string;
        plugin?: string[];
      },
    ) => {
      const formats = parseFormatsFlag(opts.to);
      if (!formats) {
        console.error(
          `Invalid --to value '${opts.to ?? ""}'. Expected comma-separated values from: pptx, html, pdf.`,
        );
        process.exitCode = 1;
        return;
      }
      const modeRaw = (opts.mode ?? "slide").trim().toLowerCase();
      if (modeRaw !== "slide" && modeRaw !== "handout") {
        console.error(`Invalid --mode value '${opts.mode ?? ""}'. Expected 'slide' or 'handout'.`);
        process.exitCode = 1;
        return;
      }
      const mode: OutputMode = modeRaw;
      const absInput = resolve(input);
      const watchDir = dirname(absInput);
      const runBuild = async (): Promise<void> => {
        const result = await buildDeck(absInput, {
          formats,
          ...(opts.out !== undefined ? { outDir: opts.out } : {}),
          ...(opts.theme !== undefined ? { themeId: opts.theme } : {}),
          noHighlight: opts.highlight === false,
          pdfSteps: opts.pdfSteps === true,
          mode,
        });
        for (const diag of result.diagnostics) {
          console.warn(formatDiagnostic(diag));
        }
        if (!result.hasErrors) {
          for (const out of result.outputs) {
            console.log(`[watch] Built ${out.format.toUpperCase()}: ${out.path} (${out.bytes} B)`);
          }
        }
      };

      await runBuild();
      console.log(`[watch] Watching ${watchDir} (Ctrl+C to stop)...`);

      let timer: ReturnType<typeof setTimeout> | null = null;
      const watcher = watch(watchDir, { recursive: false }, (_event, filename) => {
        if (!filename?.endsWith(".md")) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          void runBuild();
        }, 150);
      });

      const stop = (): void => {
        if (timer) clearTimeout(timer);
        watcher.close();
      };
      process.on("SIGINT", stop);
      process.on("SIGTERM", stop);
    },
  );

program
  .command("lint")
  .description("Check a Markdown deck for syntax, overflow, and Arabic Yeh/Kaf issues")
  .argument("<input>", "Path to the entry Markdown file")
  .option("--fix", "Fix Arabic Yeh/Kaf in Persian prose (never modifies code, math, or URLs)")
  .option("-t, --theme <id>", "Override theme ID for overflow checks")
  .action((input: string, opts: { fix?: boolean; theme?: string }) => {
    const result = lintDeck(input, {
      fix: opts.fix === true,
      ...(opts.theme !== undefined ? { themeId: opts.theme } : {}),
    });
    for (const diag of result.diagnostics) {
      const line = formatDiagnostic(diag);
      if (diag.severity === "error") console.error(line);
      else console.warn(line);
    }
    if (result.fixed) {
      console.log(`Fixed ${result.changeCount} Arabic Yeh/Kaf character(s) in '${input}'.`);
    } else if (result.diagnostics.length === 0) {
      console.log("No issues found.");
    }
    if (result.hasErrors) {
      process.exitCode = 1;
    }
  });

const templateIds = listTemplates()
  .map((t) => t.id)
  .join(", ");

program
  .command("new")
  .description("Scaffold a starter or Iranian academic Persian Markdown deck")
  .argument("[dir]", "Target directory", ".")
  .option("--template <name>", `Template name (${templateIds})`, "default")
  .option("--list", "List available templates without creating files")
  .action((dir: string, opts: { template?: string; list?: boolean }) => {
    if (opts.list) {
      for (const tpl of listTemplates()) {
        console.log(`${tpl.id}\t${tpl.nameFa} (${tpl.name}) — ${tpl.description}`);
      }
      return;
    }
    const res = scaffoldNewDeck(dir, opts.template ?? "default");
    if (!res.ok) {
      console.error(res.error);
      process.exitCode = 1;
      return;
    }
    console.log(`Created ${res.templateId ?? "default"} deck: ${res.path}`);
  });

program
  .command("verify")
  .description(
    "Validate a PPTX structurally and (on Windows) open it read-only in installed PowerPoint COM to export slide PNGs",
  )
  .argument("<pptx>", "Path to the .pptx file to verify")
  .option("-o, --out <dir>", "Directory to write exported slide PNGs")
  .option("--timeout <ms>", "COM timeout in milliseconds", String(DEFAULT_VERIFY_TIMEOUT_MS))
  .option("--width <px>", "Exported PNG width in pixels", String(DEFAULT_VERIFY_WIDTH_PX))
  .option("--no-com", "Run OOXML structural validation only (skip PowerPoint COM)")
  .option("--force-com", "Attempt PowerPoint COM open even if OOXML validation fails")
  .option("--json", "Print machine-readable JSON output")
  .action(
    async (
      pptxPath: string,
      opts: {
        out?: string;
        timeout?: string;
        width?: string;
        com?: boolean;
        forceCom?: boolean;
        json?: boolean;
      },
    ) => {
      const timeoutMs = Number(opts.timeout ?? DEFAULT_VERIFY_TIMEOUT_MS);
      const widthPx = Number(opts.width ?? DEFAULT_VERIFY_WIDTH_PX);
      const result = await verifyPptx(pptxPath, {
        ...(opts.out !== undefined ? { outDir: opts.out } : {}),
        timeoutMs,
        widthPx,
        noCom: opts.com === false,
        forceCom: opts.forceCom === true,
      });
      if (opts.json === true) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        for (const diag of result.diagnostics) {
          const line = formatDiagnostic(diag);
          if (diag.severity === "error") console.error(line);
          else console.warn(line);
        }
        console.log(`Verify: ${result.ok ? "OK" : "FAILED"} — ${result.file}`);
        console.log(
          `  OOXML: ${result.checks.ooxmlStructure} | PowerPoint Open: ${result.checks.powerpointOpen} | PNG Export: ${result.checks.slidePngExport}`,
        );
        console.log(
          `  Animations: ${result.checks.animations} | Editability: ${result.checks.editability}`,
        );
        if (result.powerpoint.slides.length > 0) {
          console.log(
            `  Exported ${result.powerpoint.slides.length} PNG(s) (PowerPoint ${result.powerpoint.version ?? "unknown"}, alreadyRunning=${result.powerpoint.alreadyRunning}, quitApp=${result.powerpoint.quitApp}).`,
          );
        }
      }
      if (!result.ok) {
        process.exitCode = 1;
      }
    },
  );

program
  .command("doctor")
  .description(
    "Audit a deck for overflow, crowding, WCAG AA contrast, image alt text, reading order, and talk time",
  )
  .argument("<input>", "Path to the entry Markdown file")
  .option("-t, --theme <id>", "Override theme ID or local .yaml/.json theme file")
  .option("--mode <mode>", "Content filter mode (slide or handout)", "slide")
  .option("--json", "Print machine-readable JSON report")
  .action((input: string, opts: { theme?: string; mode?: string; json?: boolean }) => {
    const modeRaw = (opts.mode ?? "slide").trim().toLowerCase();
    if (modeRaw !== "slide" && modeRaw !== "handout") {
      console.error(`Invalid --mode value '${opts.mode ?? ""}'. Expected 'slide' or 'handout'.`);
      process.exitCode = 1;
      return;
    }
    const doctorOpts: DoctorOptions = {
      ...(opts.theme !== undefined ? { themeId: opts.theme } : {}),
      mode: modeRaw,
    };
    const report = runDoctor(input, doctorOpts);
    if (opts.json === true) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      for (const d of report.diagnostics) {
        const line = formatDiagnostic(d);
        if (d.severity === "error") console.error(line);
        else console.warn(line);
      }
      console.log(
        `Doctor: ${report.ok ? "OK" : "ISSUES"} — ${report.slideStats.length} slide(s), ${report.totalWords} words, est. ~${report.estimatedMinutes} min (${report.diagnostics.length} finding(s)).`,
      );
    }
    if (!report.ok) {
      process.exitCode = 1;
    }
  });

await program.parseAsync(process.argv);
