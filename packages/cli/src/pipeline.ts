import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { applyBidiToDeck } from "@negar/bidi";
import {
  createDiagnostic,
  createPluginRegistry,
  type Diagnostic,
  hasErrors,
  layoutDeck,
  type NegarPlugin,
  type OutputMode,
  parseDeck,
  runPluginTransforms,
} from "@negar/core";
import { renderHtml } from "@negar/html";
import { highlightDeckCode, renderPptxWithDiagnostics } from "@negar/pptx";
import { DEFAULT_THEME_ID, getTemplate, getTheme, listTemplates, themes } from "@negar/themes";
import {
  collectLocalImageAssets,
  collectLogoAsset,
  createOsIncludeResolver,
  resolveDeckTheme,
} from "./fs-sandbox.ts";
import { fixArabicCharsOutsideProtected, lintZwnjOutsideProtected } from "./lint-fix.ts";
import { exportPdfFromHtml, type PdfExporter } from "./pdf.ts";
import { createSandboxedDeckFileReader, loadPluginsFromPaths } from "./plugins.ts";

export type OutputFormat = "pptx" | "html" | "pdf";

export interface BuildOptions {
  readonly formats?: readonly OutputFormat[];
  readonly outDir?: string;
  readonly themeId?: string;
  readonly noHighlight?: boolean;
  readonly pdfSteps?: boolean;
  readonly mode?: OutputMode;
  readonly plugins?: readonly NegarPlugin[];
  readonly pluginPaths?: readonly string[];
  readonly pdfExporter?: PdfExporter;
}

export interface BuiltOutput {
  readonly format: OutputFormat;
  readonly path: string;
  readonly bytes: number;
}

export interface BuildResult {
  readonly outputs: BuiltOutput[];
  readonly diagnostics: Diagnostic[];
  readonly hasErrors: boolean;
  readonly elapsedMs: number;
}

export interface LintResult {
  readonly diagnostics: Diagnostic[];
  readonly hasErrors: boolean;
  readonly fixed: boolean;
  readonly changeCount: number;
}

export function formatDiagnostic(diag: Diagnostic): string {
  const file = diag.location.file ?? "<input>";
  return `${file}:${diag.location.line}:${diag.location.column} [${diag.code}] ${diag.severity}: ${diag.message} -> ${diag.suggestion}`;
}

export function parseFormatsFlag(raw: string | undefined): OutputFormat[] | null {
  if (!raw || raw.trim().length === 0) {
    return ["pptx", "html"];
  }
  const seen = new Set<OutputFormat>();
  for (const part of raw.split(",")) {
    const token = part.trim().toLowerCase();
    if (token === "pptx" || token === "html" || token === "pdf") {
      seen.add(token);
    } else if (token.length > 0) {
      return null;
    }
  }
  return seen.size > 0 ? [...seen] : null;
}

export interface CliBuildFlags {
  readonly out?: string;
  readonly theme?: string;
  readonly highlight?: boolean;
  readonly pdfSteps?: boolean;
  readonly plugin?: readonly string[];
}

/** Shared option mapper for both `negar build` and `negar watch` so flags stay in parity. */
export function buildOptionsFromCliFlags(
  formats: readonly OutputFormat[],
  mode: OutputMode,
  flags: CliBuildFlags,
): BuildOptions {
  return {
    formats,
    ...(flags.out !== undefined ? { outDir: flags.out } : {}),
    ...(flags.theme !== undefined ? { themeId: flags.theme } : {}),
    noHighlight: flags.highlight === false,
    pdfSteps: flags.pdfSteps === true,
    mode,
    ...(flags.plugin && flags.plugin.length > 0 ? { pluginPaths: [...flags.plugin] } : {}),
  };
}

function sortDiagnostics(diags: readonly Diagnostic[]): Diagnostic[] {
  return [...diags].sort((a, b) => {
    const fa = a.location.file ?? "";
    const fb = b.location.file ?? "";
    if (fa !== fb) return fa < fb ? -1 : 1;
    if (a.location.line !== b.location.line) return a.location.line - b.location.line;
    if (a.location.column !== b.location.column) return a.location.column - b.location.column;
    if (a.code !== b.code) return a.code < b.code ? -1 : 1;
    return a.message < b.message ? -1 : a.message > b.message ? 1 : 0;
  });
}

function stemName(filePath: string): string {
  const base = basename(filePath);
  const ext = extname(base);
  return ext.length > 0 ? base.slice(0, -ext.length) : base;
}

/** Compile a Markdown deck file into PPTX and/or offline single-file HTML. */
export async function buildDeck(
  inputPath: string,
  options: BuildOptions = {},
): Promise<BuildResult> {
  const started = Date.now();
  const absInput = resolve(inputPath);
  if (!existsSync(absInput)) {
    const diag = createDiagnostic(
      "NEG-CLI-001",
      "error",
      `Input file not found: '${inputPath}'.`,
      { file: basename(inputPath), line: 1, column: 1 },
      "Check the Markdown file path (quote paths containing spaces).",
    );
    return { outputs: [], diagnostics: [diag], hasErrors: true, elapsedMs: Date.now() - started };
  }

  const rootDir = dirname(absInput);
  const entryFile = basename(absInput);
  const markdown = readFileSync(absInput, "utf8");
  const formats = options.formats ?? ["pptx", "html"];
  const diagnostics: Diagnostic[] = [];
  const activePlugins: NegarPlugin[] = [...(options.plugins ?? [])];
  if (options.pluginPaths && options.pluginPaths.length > 0) {
    const loaded = await loadPluginsFromPaths(options.pluginPaths, process.cwd());
    diagnostics.push(...loaded.diagnostics);
    activePlugins.push(...loaded.plugins);
  }

  const parsed = parseDeck(markdown, {
    file: entryFile,
    includeResolver: createOsIncludeResolver(rootDir),
    ...(options.mode !== undefined ? { mode: options.mode } : {}),
    ...(activePlugins.length > 0
      ? {
          plugins: activePlugins,
          readDeckFile: createSandboxedDeckFileReader(rootDir),
        }
      : {}),
  });
  diagnostics.push(...parsed.diagnostics);

  const requestedThemeId = options.themeId ?? parsed.metadata.theme ?? DEFAULT_THEME_ID;
  const theme = resolveDeckTheme(requestedThemeId, themes, {
    rootDir,
    entryFile,
    diagnostics,
  });
  if (!theme) {
    return {
      outputs: [],
      diagnostics: sortDiagnostics(diagnostics),
      hasErrors: true,
      elapsedMs: Date.now() - started,
    };
  }

  const assets = collectLocalImageAssets(parsed.slides, rootDir, diagnostics);
  if (formats.includes("pptx")) {
    const assetById = new Map(assets.map((a) => [a.id, a]));
    for (const slide of parsed.slides) {
      if (slide.layout !== "full-bleed") continue;
      for (const el of slide.elements) {
        if (el.kind === "image" && el.resolvedAssetId) {
          const asset = assetById.get(el.resolvedAssetId);
          if (asset?.mimeType === "image/svg+xml") {
            diagnostics.push(
              createDiagnostic(
                "NEG-ASSET-002",
                "warning",
                `SVG full-bleed image '${asset.sourcePath}' renders in HTML/PDF/Preview, but PowerPoint requires a PNG/JPEG image for reliable display.`,
                el.location,
                "Supply a `.png` or `.jpg` background image for full-bleed slides.",
              ),
            );
          }
        }
      }
    }
  }
  const logoAsset = collectLogoAsset(parsed.metadata.logo, rootDir, diagnostics, entryFile);
  if (logoAsset) {
    assets.push(logoAsset);
    if (logoAsset.mimeType === "image/svg+xml" && formats.includes("pptx")) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-002",
          "warning",
          `SVG logo '${logoAsset.sourcePath}' renders in HTML/PDF/Preview, but PowerPoint requires a PNG/JPEG logo for reliable display.`,
          { file: entryFile, line: 1, column: 1 },
          "Supply a `.png` logo file in frontmatter `logo:` so PowerPoint displays it cleanly.",
        ),
      );
    }
  }
  const bidiDeck = applyBidiToDeck(parsed);
  let ir = layoutDeck(bidiDeck, { theme, assets });

  if (activePlugins.length > 0) {
    const registry = createPluginRegistry(activePlugins);
    const transformed = runPluginTransforms(registry, ir);
    ir = transformed.deck;
    diagnostics.push(...transformed.diagnostics);
  }

  if (!options.noHighlight) {
    ir = await highlightDeckCode(ir);
  }

  const allDiags = sortDiagnostics([...ir.diagnostics, ...diagnostics]);
  // Deduplicate diagnostics carried forward from parsed -> bidiDeck -> layoutDeck.
  const deduped: Diagnostic[] = [];
  const seenKeys = new Set<string>();
  for (const d of allDiags) {
    const key = `${d.location.file ?? ""}:${d.location.line}:${d.location.column}:${d.code}:${d.message}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      deduped.push(d);
    }
  }

  if (hasErrors(deduped)) {
    return {
      outputs: [],
      diagnostics: deduped,
      hasErrors: true,
      elapsedMs: Date.now() - started,
    };
  }

  const outDir = resolve(options.outDir ?? rootDir);
  mkdirSync(outDir, { recursive: true });
  const baseStem = stemName(absInput);
  const stem = options.mode === "handout" ? `${baseStem}-handout` : baseStem;
  const outputs: BuiltOutput[] = [];

  const pptxDiagnostics: Diagnostic[] = [];
  const pdfDiagnostics: Diagnostic[] = [];
  const pendingWrites: Array<{ format: OutputFormat; path: string; bytes: Uint8Array }> = [];
  let cachedHtml: string | null = null;
  const getHtml = (): string => {
    if (cachedHtml === null) {
      cachedHtml = renderHtml(ir, { codeFont: theme.typography.codeFont });
    }
    return cachedHtml;
  };

  for (const format of formats) {
    if (format === "pptx") {
      const rendered = renderPptxWithDiagnostics(ir, {
        codeFont: theme.typography.codeFont,
        ...(theme.typography.codeFontAdvanceRatio !== undefined
          ? { codeFontAdvanceRatio: theme.typography.codeFontAdvanceRatio }
          : {}),
      });
      pptxDiagnostics.push(...rendered.diagnostics);
      pendingWrites.push({
        format: "pptx",
        path: join(outDir, `${stem}.pptx`),
        bytes: rendered.bytes,
      });
    } else if (format === "html") {
      const buf = Buffer.from(getHtml(), "utf8");
      pendingWrites.push({
        format: "html",
        path: join(outDir, `${stem}.html`),
        bytes: buf,
      });
    } else if (format === "pdf") {
      // Abort PDF launch early if earlier stages (e.g. PPTX math) already reported errors.
      if (hasErrors([...deduped, ...pptxDiagnostics])) {
        continue;
      }
      const exporter = options.pdfExporter ?? exportPdfFromHtml;
      const pdfRes = await exporter(getHtml(), {
        widthIn: ir.theme.slideSize.widthIn,
        heightIn: ir.theme.slideSize.heightIn,
        steps: options.pdfSteps === true,
        file: entryFile,
      });
      if (!pdfRes.ok) {
        pdfDiagnostics.push(pdfRes.diagnostic);
      } else {
        pendingWrites.push({
          format: "pdf",
          path: join(outDir, `${stem}.pdf`),
          bytes: pdfRes.bytes,
        });
      }
    }
  }

  const finalDiags = sortDiagnostics([...deduped, ...pptxDiagnostics, ...pdfDiagnostics]);
  if (hasErrors(finalDiags)) {
    return {
      outputs: [],
      diagnostics: finalDiags,
      hasErrors: true,
      elapsedMs: Date.now() - started,
    };
  }

  for (const pending of pendingWrites) {
    writeFileSync(pending.path, pending.bytes);
    outputs.push({ format: pending.format, path: pending.path, bytes: pending.bytes.byteLength });
  }

  return {
    outputs,
    diagnostics: finalDiags,
    hasErrors: false,
    elapsedMs: Date.now() - started,
  };
}

/**
 * Lint a Markdown deck (parser, layout overflow, and Arabic Yeh/Kaf checks).
 * Modifies the `.md` file only when `options.fix` is explicitly `true`,
 * and never alters frontmatter, code, math, or URLs.
 */
export function lintDeck(
  inputPath: string,
  options: { readonly fix?: boolean; readonly themeId?: string } = {},
): LintResult {
  const absInput = resolve(inputPath);
  if (!existsSync(absInput)) {
    return {
      diagnostics: [
        createDiagnostic(
          "NEG-CLI-001",
          "error",
          `Input file not found: '${inputPath}'.`,
          { file: basename(inputPath), line: 1, column: 1 },
          "Check the Markdown file path.",
        ),
      ],
      hasErrors: true,
      fixed: false,
      changeCount: 0,
    };
  }

  const rootDir = dirname(absInput);
  const entryFile = basename(absInput);
  const original = readFileSync(absInput, "utf8");
  const fixResult = fixArabicCharsOutsideProtected(original, entryFile);

  let sourceToCheck = original;
  let fixed = false;
  if (options.fix && fixResult.changeCount > 0) {
    writeFileSync(absInput, fixResult.fixedText, "utf8");
    sourceToCheck = fixResult.fixedText;
    fixed = true;
  }

  const parsed = parseDeck(sourceToCheck, {
    file: entryFile,
    includeResolver: createOsIncludeResolver(rootDir),
  });
  const themeId = options.themeId ?? parsed.metadata.theme ?? DEFAULT_THEME_ID;
  const theme = getTheme(themeId) ?? getTheme(DEFAULT_THEME_ID);
  const layoutDiags = theme ? layoutDeck(applyBidiToDeck(parsed), { theme }).diagnostics : [];
  const zwnjWarnings = lintZwnjOutsideProtected(sourceToCheck, entryFile).warnings;

  const combined = sortDiagnostics([
    ...layoutDiags,
    ...(fixed ? [] : fixResult.warnings),
    ...zwnjWarnings,
  ]);
  return {
    diagnostics: combined,
    hasErrors: hasErrors(combined),
    fixed,
    changeCount: fixResult.changeCount,
  };
}

export interface ScaffoldResult {
  readonly ok: boolean;
  readonly path?: string;
  readonly templateId?: string;
  readonly error?: string;
}

/** Scaffold a starter or Iranian academic Markdown presentation without overwriting an existing file. */
export function scaffoldNewDeck(targetDir: string, template = "default"): ScaffoldResult {
  const resolvedTemplate = getTemplate(template.trim());
  if (!resolvedTemplate) {
    const valid = listTemplates()
      .map((t) => t.id)
      .join(", ");
    return {
      ok: false,
      error: `Unknown template '${template}'. Available templates: ${valid}.`,
    };
  }
  const dir = resolve(targetDir);
  mkdirSync(dir, { recursive: true });
  const targetPath = join(dir, "slides.md");
  if (existsSync(targetPath)) {
    return {
      ok: false,
      error: `File already exists: '${targetPath}'. Choose another directory to avoid overwriting it.`,
    };
  }
  writeFileSync(targetPath, resolvedTemplate.markdown, "utf8");
  return { ok: true, path: targetPath, templateId: resolvedTemplate.id };
}
