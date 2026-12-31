import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { applyBidiToDeck } from "@negar/bidi";
import {
  analyzeDeckHealth,
  createDiagnostic,
  type DeckHealthReport,
  type Diagnostic,
  layoutDeck,
  type OutputMode,
  parseDeck,
} from "@negar/core";
import { DEFAULT_THEME_ID, themes } from "@negar/themes";
import {
  collectLocalImageAssets,
  collectLogoAsset,
  createOsIncludeResolver,
  resolveDeckTheme,
} from "./fs-sandbox.ts";

export interface DoctorOptions {
  readonly themeId?: string;
  readonly mode?: OutputMode;
}

export interface DoctorResult {
  readonly file: string;
  readonly ok: boolean;
  readonly diagnostics: Diagnostic[];
  readonly estimatedMinutes: number;
  readonly estimatedSeconds: number;
  readonly totalWords: number;
  readonly slideStats: DeckHealthReport["slideStats"];
}

/** Run `negar doctor` on a Markdown deck file without modifying files on disk. */
export function runDoctor(inputPath: string, options: DoctorOptions = {}): DoctorResult {
  const absInput = resolve(inputPath);
  const entryFile = basename(inputPath);
  if (!existsSync(absInput)) {
    const diag = createDiagnostic(
      "NEG-CLI-001",
      "error",
      `Input file not found: '${inputPath}'.`,
      { file: entryFile, line: 1, column: 1 },
      "Check the Markdown file path (quote paths containing spaces).",
    );
    return {
      file: absInput,
      ok: false,
      diagnostics: [diag],
      estimatedMinutes: 0,
      estimatedSeconds: 0,
      totalWords: 0,
      slideStats: [],
    };
  }

  const rootDir = dirname(absInput);
  const markdown = readFileSync(absInput, "utf8");
  const parsed = parseDeck(markdown, {
    file: entryFile,
    includeResolver: createOsIncludeResolver(rootDir),
    ...(options.mode !== undefined ? { mode: options.mode } : {}),
  });
  const diagnostics: Diagnostic[] = [...parsed.diagnostics];
  const requestedTheme = options.themeId ?? parsed.metadata.theme ?? DEFAULT_THEME_ID;
  const theme = resolveDeckTheme(requestedTheme, themes, {
    rootDir,
    entryFile,
    diagnostics,
  });
  if (!theme) {
    return {
      file: absInput,
      ok: false,
      diagnostics,
      estimatedMinutes: 0,
      estimatedSeconds: 0,
      totalWords: 0,
      slideStats: [],
    };
  }

  const assets = collectLocalImageAssets(parsed.slides, rootDir, diagnostics);
  const logoAsset = collectLogoAsset(parsed.metadata.logo, rootDir, diagnostics, entryFile);
  if (logoAsset) assets.push(logoAsset);
  const ir = layoutDeck(applyBidiToDeck(parsed), { theme, assets });
  const health = analyzeDeckHealth(ir);
  const merged = [...diagnostics, ...health.diagnostics];
  return {
    file: absInput,
    ok: !merged.some((d) => d.severity === "error"),
    diagnostics: merged,
    estimatedMinutes: health.estimatedMinutes,
    estimatedSeconds: health.estimatedSeconds,
    totalWords: health.totalWords,
    slideStats: health.slideStats,
  };
}
