import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { createDiagnostic, type Diagnostic } from "@negar/core";
import { type OoxmlValidationResult, validateOoxmlBuffer } from "@negar/pptx";

export const VERIFY_JSON_PREFIX = "NEGAR_VERIFY_JSON:";
export const DEFAULT_VERIFY_TIMEOUT_MS = 60_000;
export const DEFAULT_VERIFY_WIDTH_PX = 1280;
export const MIN_VERIFY_TIMEOUT_MS = 1_000;
export const MAX_VERIFY_TIMEOUT_MS = 600_000;
export const MIN_VERIFY_WIDTH_PX = 320;
export const MAX_VERIFY_WIDTH_PX = 3840;

export type VerifyCheckStatus = "passed" | "failed" | "skipped" | "unverified";

export interface VerifySlideExport {
  readonly index: number;
  readonly pngPath: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly bytes: number;
}

export interface PowerPointComReport {
  readonly attempted: boolean;
  readonly opened: boolean;
  readonly version?: string;
  readonly slideCount?: number;
  readonly widthPt?: number;
  readonly heightPt?: number;
  readonly alreadyRunning: boolean;
  readonly closedOurPresentation: boolean;
  readonly quitApp: boolean;
  readonly slides: readonly VerifySlideExport[];
  readonly error?: string;
  readonly timedOut?: boolean;
  readonly killedNewPids?: readonly number[];
}

export interface VerifyPptxResult {
  readonly ok: boolean;
  readonly file: string;
  readonly ooxml: OoxmlValidationResult | null;
  readonly powerpoint: PowerPointComReport;
  readonly checks: {
    readonly ooxmlStructure: VerifyCheckStatus;
    readonly powerpointOpen: VerifyCheckStatus;
    readonly slidePngExport: VerifyCheckStatus;
    /** Always `unverified` — COM Open/Export does not play animations or test editing. */
    readonly animations: "unverified";
    /** Always `unverified` — COM Open/Export does not test manual user editability. */
    readonly editability: "unverified";
  };
  readonly diagnostics: readonly Diagnostic[];
  readonly elapsedMs: number;
}

export interface VerifyComRunRequest {
  readonly tempPptxPath: string;
  readonly outDir: string;
  readonly widthPx: number;
  readonly timeoutMs: number;
}

export interface VerifyComRunOutput {
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
  readonly spawnError?: string;
}

export type VerifyComRunner = (request: VerifyComRunRequest) => Promise<VerifyComRunOutput>;

export interface VerifyPptxOptions {
  readonly outDir?: string;
  readonly timeoutMs?: number;
  readonly widthPx?: number;
  /** Skip PowerPoint COM and run OOXML structural validation only. */
  readonly noCom?: boolean;
  /** Attempt PowerPoint COM open even when OOXML validation reported errors. */
  readonly forceCom?: boolean;
  /** Injectable platform override for cross-platform unit tests. */
  readonly platform?: NodeJS.Platform;
  /** Injectable COM subprocess runner for unit tests. */
  readonly comRunner?: VerifyComRunner;
  /** Injectable POWERPNT PID listing helper for unit tests. */
  readonly listPowerPointPids?: () => readonly number[];
  /** Injectable PID terminator helper for unit tests. */
  readonly killPid?: (pid: number) => boolean;
}

interface ParsedComPayload {
  readonly ok: boolean;
  readonly version?: string;
  readonly slideCount?: number;
  readonly widthPt?: number;
  readonly heightPt?: number;
  readonly alreadyRunning: boolean;
  readonly closedOurPresentation: boolean;
  readonly quitApp: boolean;
  readonly slides: readonly VerifySlideExport[];
  readonly error?: string;
}

/**
 * Static PowerShell script for Windows PowerPoint COM verification.
 * All caller paths and options arrive exclusively via environment variables
 * (UTF-16LE on Windows), preventing quoting bugs and script injection.
 */
export function buildPowerPointVerifyScript(): string {
  return [
    '$ErrorActionPreference = "Stop"',
    "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
    "$pptxPath = $env:NEGAR_VERIFY_PPTX",
    "$outDir = $env:NEGAR_VERIFY_OUT",
    "$widthPx = [int]$env:NEGAR_VERIFY_WIDTH",
    "$existing = @(Get-Process POWERPNT -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)",
    "$alreadyRunning = ($existing.Count -gt 0)",
    "$app = $null",
    "$pres = $null",
    "$prevAlerts = $null",
    "$closedOur = $false",
    "$quitApp = $false",
    "$version = $null",
    "$slideCount = 0",
    "$widthPt = 0.0",
    "$heightPt = 0.0",
    "$slides = @()",
    "$opened = $false",
    "$errMsg = $null",
    "try {",
    "  New-Item -ItemType Directory -Force -Path $outDir | Out-Null",
    "  $app = New-Object -ComObject PowerPoint.Application",
    "  $version = [string]$app.Version",
    "  $prevAlerts = $app.DisplayAlerts",
    "  $app.DisplayAlerts = 1",
    "  $pres = $app.Presentations.Open($pptxPath, -1, 0, 0)",
    "  $opened = $true",
    "  $slideCount = [int]$pres.Slides.Count",
    "  $widthPt = [double]$pres.PageSetup.SlideWidth",
    "  $heightPt = [double]$pres.PageSetup.SlideHeight",
    "  $heightPx = [int][math]::Max(1, [math]::Round($widthPx * $heightPt / [math]::Max(1.0, $widthPt)))",
    "  for ($i = 1; $i -le $slideCount; $i++) {",
    '    $name = "slide-{0:D2}.png" -f $i',
    "    $pngPath = Join-Path $outDir $name",
    '    $pres.Slides.Item($i).Export($pngPath, "PNG", $widthPx, $heightPx)',
    "    $bytes = [int64](Get-Item -LiteralPath $pngPath).Length",
    "    $slides += @{ index = $i; pngPath = $pngPath; widthPx = $widthPx; heightPx = $heightPx; bytes = $bytes }",
    "  }",
    "} catch {",
    "  $errMsg = $_.Exception.Message",
    "} finally {",
    "  if ($null -ne $pres) {",
    "    try { $pres.Close(); $closedOur = $true } catch {}",
    "    try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($pres) } catch {}",
    "  }",
    "  if ($null -ne $app) {",
    "    if ($alreadyRunning -and $null -ne $prevAlerts) {",
    "      try { $app.DisplayAlerts = $prevAlerts } catch {}",
    "    }",
    "    if (-not $alreadyRunning) {",
    "      try {",
    "        if ($app.Presentations.Count -eq 0) { $app.Quit(); $quitApp = $true }",
    "      } catch {}",
    "    }",
    "    try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) } catch {}",
    "  }",
    "}",
    "$payload = @{",
    "  ok = ($opened -and $null -eq $errMsg)",
    "  version = $version",
    "  slideCount = $slideCount",
    "  widthPt = $widthPt",
    "  heightPt = $heightPt",
    "  alreadyRunning = $alreadyRunning",
    "  closedOurPresentation = $closedOur",
    "  quitApp = $quitApp",
    "  slides = $slides",
    "  error = $errMsg",
    "}",
    `Write-Output ("${VERIFY_JSON_PREFIX}" + ($payload | ConvertTo-Json -Compress -Depth 6))`,
  ].join("\n");
}

/** Encode a PowerShell script as UTF-16LE base64 for `-EncodedCommand` (no execution-policy change). */
export function encodePowerShellCommand(script: string): string {
  return Buffer.from(script, "utf16le").toString("base64");
}

/** Parse the JSON payload emitted by `buildPowerPointVerifyScript()`, ignoring CLIXML noise. */
export function parseVerifyScriptOutput(stdout: string): ParsedComPayload | null {
  const lines = stdout.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]?.trim() ?? "";
    if (!line.startsWith(VERIFY_JSON_PREFIX)) continue;
    const raw = line.slice(VERIFY_JSON_PREFIX.length);
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const rawSlides = Array.isArray(parsed["slides"]) ? parsed["slides"] : [];
      const slides: VerifySlideExport[] = rawSlides
        .filter(
          (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
        )
        .map((item) => ({
          index: typeof item["index"] === "number" ? item["index"] : 0,
          pngPath: typeof item["pngPath"] === "string" ? item["pngPath"] : "",
          widthPx: typeof item["widthPx"] === "number" ? item["widthPx"] : 0,
          heightPx: typeof item["heightPx"] === "number" ? item["heightPx"] : 0,
          bytes: typeof item["bytes"] === "number" ? item["bytes"] : 0,
        }));
      return {
        ok: parsed["ok"] === true,
        ...(typeof parsed["version"] === "string" && parsed["version"].length > 0
          ? { version: parsed["version"] }
          : {}),
        ...(typeof parsed["slideCount"] === "number" ? { slideCount: parsed["slideCount"] } : {}),
        ...(typeof parsed["widthPt"] === "number" ? { widthPt: parsed["widthPt"] } : {}),
        ...(typeof parsed["heightPt"] === "number" ? { heightPt: parsed["heightPt"] } : {}),
        alreadyRunning: parsed["alreadyRunning"] === true,
        closedOurPresentation: parsed["closedOurPresentation"] === true,
        quitApp: parsed["quitApp"] === true,
        slides,
        ...(typeof parsed["error"] === "string" && parsed["error"].length > 0
          ? { error: parsed["error"] }
          : {}),
      };
    } catch {
      return null;
    }
  }
  return null;
}

function defaultListPowerPointPids(): number[] {
  if (process.platform !== "win32") return [];
  const res = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Get-Process POWERPNT -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id",
    ],
    { encoding: "utf8", windowsHide: true, timeout: 5_000 },
  );
  if (res.status !== 0 && !res.stdout) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((line) => Number.parseInt(line.trim(), 10))
    .filter((n) => Number.isInteger(n) && n > 0);
}

function defaultKillPid(pid: number): boolean {
  try {
    process.kill(pid, "SIGKILL");
    return true;
  } catch {
    return false;
  }
}

async function defaultComRunner(req: VerifyComRunRequest): Promise<VerifyComRunOutput> {
  const encoded = encodePowerShellCommand(buildPowerPointVerifyScript());
  return new Promise<VerifyComRunOutput>((resolvePromise) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
      {
        windowsHide: true,
        env: {
          ...process.env,
          NEGAR_VERIFY_PPTX: req.tempPptxPath,
          NEGAR_VERIFY_OUT: req.outDir,
          NEGAR_VERIFY_WIDTH: String(req.widthPx),
        },
      },
    );

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, req.timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        exitCode: null,
        stdout,
        stderr,
        timedOut,
        spawnError: err.message,
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        exitCode: code,
        stdout,
        stderr,
        timedOut,
      });
    });
  });
}

function emptyComReport(alreadyRunning: boolean): PowerPointComReport {
  return {
    attempted: false,
    opened: false,
    alreadyRunning,
    closedOurPresentation: false,
    quitApp: false,
    slides: [],
  };
}

/**
 * Verify a PPTX file using cross-platform OOXML validation and (on Windows)
 * read-only installed PowerPoint COM opening + PNG slide export.
 *
 * Safety guarantees:
 * - Copies the PPTX to a temp file before opening so the source file is never locked/modified.
 * - Never closes or saves presentations that were already open in PowerPoint.
 * - Only quits PowerPoint when it was not already running and has 0 remaining presentations.
 * - On timeout, only kills `POWERPNT` PIDs newly spawned during this run.
 * - Always reports `animations: "unverified"` and `editability: "unverified"`.
 */
export async function verifyPptx(
  inputPath: string,
  options: VerifyPptxOptions = {},
): Promise<VerifyPptxResult> {
  const started = Date.now();
  const absInput = resolve(inputPath);
  const fileLabel = basename(inputPath);
  const platform = options.platform ?? process.platform;
  const timeoutMs = options.timeoutMs ?? DEFAULT_VERIFY_TIMEOUT_MS;
  const widthPx = options.widthPx ?? DEFAULT_VERIFY_WIDTH_PX;
  const diagnostics: Diagnostic[] = [];

  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < MIN_VERIFY_TIMEOUT_MS ||
    timeoutMs > MAX_VERIFY_TIMEOUT_MS
  ) {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-002",
        "error",
        `Invalid verify timeout '${timeoutMs}'. Expected integer milliseconds between ${MIN_VERIFY_TIMEOUT_MS} and ${MAX_VERIFY_TIMEOUT_MS}.`,
        { file: fileLabel, line: 1, column: 1 },
        `Pass --timeout between ${MIN_VERIFY_TIMEOUT_MS} and ${MAX_VERIFY_TIMEOUT_MS}.`,
      ),
    );
    return {
      ok: false,
      file: absInput,
      ooxml: null,
      powerpoint: emptyComReport(false),
      checks: {
        ooxmlStructure: "skipped",
        powerpointOpen: "skipped",
        slidePngExport: "skipped",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  if (
    !Number.isInteger(widthPx) ||
    widthPx < MIN_VERIFY_WIDTH_PX ||
    widthPx > MAX_VERIFY_WIDTH_PX
  ) {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-002",
        "error",
        `Invalid PNG width '${widthPx}'. Expected integer pixels between ${MIN_VERIFY_WIDTH_PX} and ${MAX_VERIFY_WIDTH_PX}.`,
        { file: fileLabel, line: 1, column: 1 },
        `Pass --width between ${MIN_VERIFY_WIDTH_PX} and ${MAX_VERIFY_WIDTH_PX}.`,
      ),
    );
    return {
      ok: false,
      file: absInput,
      ooxml: null,
      powerpoint: emptyComReport(false),
      checks: {
        ooxmlStructure: "skipped",
        powerpointOpen: "skipped",
        slidePngExport: "skipped",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  if (!existsSync(absInput) || !statSync(absInput).isFile()) {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-002",
        "error",
        `PPTX file not found: '${inputPath}'.`,
        { file: fileLabel, line: 1, column: 1 },
        "Provide an existing .pptx file path (quote paths containing spaces).",
      ),
    );
    return {
      ok: false,
      file: absInput,
      ooxml: null,
      powerpoint: emptyComReport(false),
      checks: {
        ooxmlStructure: "skipped",
        powerpointOpen: "skipped",
        slidePngExport: "skipped",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  if (extname(absInput).toLowerCase() !== ".pptx") {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-002",
        "warning",
        `Expected a .pptx extension, received '${extname(absInput) || "(none)"}'.`,
        { file: fileLabel, line: 1, column: 1 },
        "Pass a .pptx deck produced by `negar build --to pptx`.",
      ),
    );
  }

  const buffer = readFileSync(absInput);
  const ooxml = validateOoxmlBuffer(buffer, fileLabel);
  if (!ooxml.ok) {
    for (const err of ooxml.errors) {
      diagnostics.push(
        createDiagnostic(
          "NEG-VERIFY-005",
          "error",
          `OOXML validation error: ${err}`,
          { file: fileLabel, line: 1, column: 1 },
          "Fix the reported OOXML structure issue before opening in PowerPoint.",
        ),
      );
    }
  }

  if (options.noCom === true) {
    return {
      ok: ooxml.ok,
      file: absInput,
      ooxml,
      powerpoint: emptyComReport(false),
      checks: {
        ooxmlStructure: ooxml.ok ? "passed" : "failed",
        powerpointOpen: "skipped",
        slidePngExport: "skipped",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  if (!ooxml.ok && options.forceCom !== true) {
    return {
      ok: false,
      file: absInput,
      ooxml,
      powerpoint: emptyComReport(false),
      checks: {
        ooxmlStructure: "failed",
        powerpointOpen: "skipped",
        slidePngExport: "skipped",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  if (platform !== "win32") {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-001",
        "warning",
        `PowerPoint COM verification requires Windows desktop PowerPoint (current platform: '${platform}'). OOXML check completed.`,
        { file: fileLabel, line: 1, column: 1 },
        "Run `negar verify` on Windows with Microsoft PowerPoint installed, or pass --no-com for structural validation only.",
      ),
    );
    return {
      ok: ooxml.ok,
      file: absInput,
      ooxml,
      powerpoint: emptyComReport(false),
      checks: {
        ooxmlStructure: ooxml.ok ? "passed" : "failed",
        powerpointOpen: "unverified",
        slidePngExport: "skipped",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  const listPids = options.listPowerPointPids ?? defaultListPowerPointPids;
  const killPid = options.killPid ?? defaultKillPid;
  const comRunner = options.comRunner ?? defaultComRunner;
  const preExistingPids = new Set(listPids());
  const alreadyRunningBefore = preExistingPids.size > 0;

  const tempDir = mkdtempSync(join(tmpdir(), "negar-verify-"));
  const tempPptxPath = join(tempDir, "input.pptx");
  const outDir = resolve(options.outDir ?? join(tempDir, "png"));
  let comOutput: VerifyComRunOutput;

  try {
    copyFileSync(absInput, tempPptxPath);
    mkdirSync(outDir, { recursive: true });
    comOutput = await comRunner({ tempPptxPath, outDir, widthPx, timeoutMs });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  if (comOutput.timedOut) {
    const postPids = listPids();
    const killedNewPids: number[] = [];
    for (const pid of postPids) {
      if (!preExistingPids.has(pid)) {
        if (killPid(pid)) killedNewPids.push(pid);
      }
    }
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-003",
        "error",
        `PowerPoint COM verification timed out after ${timeoutMs} ms.`,
        { file: fileLabel, line: 1, column: 1 },
        alreadyRunningBefore
          ? "Check your open PowerPoint window for any Repair/modal dialog (pre-existing POWERPNT PIDs were NOT terminated)."
          : "Increase --timeout or inspect the file for Repair/modal dialogs.",
      ),
    );
    return {
      ok: false,
      file: absInput,
      ooxml,
      powerpoint: {
        attempted: true,
        opened: false,
        alreadyRunning: alreadyRunningBefore,
        closedOurPresentation: false,
        quitApp: false,
        slides: [],
        timedOut: true,
        killedNewPids,
        error: `Timed out after ${timeoutMs} ms`,
      },
      checks: {
        ooxmlStructure: ooxml.ok ? "passed" : "failed",
        powerpointOpen: "failed",
        slidePngExport: "failed",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  if (comOutput.spawnError) {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-004",
        "error",
        `Failed to launch PowerShell for PowerPoint COM verification: ${comOutput.spawnError}`,
        { file: fileLabel, line: 1, column: 1 },
        "Ensure Windows PowerShell (`powershell.exe`) and desktop PowerPoint are installed.",
      ),
    );
    return {
      ok: false,
      file: absInput,
      ooxml,
      powerpoint: {
        attempted: true,
        opened: false,
        alreadyRunning: alreadyRunningBefore,
        closedOurPresentation: false,
        quitApp: false,
        slides: [],
        error: comOutput.spawnError,
      },
      checks: {
        ooxmlStructure: ooxml.ok ? "passed" : "failed",
        powerpointOpen: "failed",
        slidePngExport: "failed",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  const parsed = parseVerifyScriptOutput(comOutput.stdout);
  if (!parsed) {
    const detail = comOutput.stderr.trim() || `exit code ${String(comOutput.exitCode)}`;
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-004",
        "error",
        `PowerPoint COM verification produced no structured result (${detail}).`,
        { file: fileLabel, line: 1, column: 1 },
        "Confirm Microsoft PowerPoint desktop is installed and activated on this Windows machine.",
      ),
    );
    return {
      ok: false,
      file: absInput,
      ooxml,
      powerpoint: {
        attempted: true,
        opened: false,
        alreadyRunning: alreadyRunningBefore,
        closedOurPresentation: false,
        quitApp: false,
        slides: [],
        error: detail,
      },
      checks: {
        ooxmlStructure: ooxml.ok ? "passed" : "failed",
        powerpointOpen: "failed",
        slidePngExport: "failed",
        animations: "unverified",
        editability: "unverified",
      },
      diagnostics,
      elapsedMs: Date.now() - started,
    };
  }

  const exportOk =
    parsed.ok && (parsed.slideCount ?? 0) > 0 && parsed.slides.length === parsed.slideCount;
  if (!parsed.ok) {
    diagnostics.push(
      createDiagnostic(
        "NEG-VERIFY-004",
        "error",
        `PowerPoint failed to open or export PPTX: ${parsed.error ?? "unknown COM error"}`,
        { file: fileLabel, line: 1, column: 1 },
        "Inspect OOXML errors and test opening the deck manually in PowerPoint.",
      ),
    );
  }

  return {
    ok: ooxml.ok && exportOk,
    file: absInput,
    ooxml,
    powerpoint: {
      attempted: true,
      opened: parsed.ok,
      ...(parsed.version !== undefined ? { version: parsed.version } : {}),
      ...(parsed.slideCount !== undefined ? { slideCount: parsed.slideCount } : {}),
      ...(parsed.widthPt !== undefined ? { widthPt: parsed.widthPt } : {}),
      ...(parsed.heightPt !== undefined ? { heightPt: parsed.heightPt } : {}),
      alreadyRunning: parsed.alreadyRunning || alreadyRunningBefore,
      closedOurPresentation: parsed.closedOurPresentation,
      quitApp: parsed.quitApp,
      slides: parsed.slides,
      ...(parsed.error !== undefined ? { error: parsed.error } : {}),
    },
    checks: {
      ooxmlStructure: ooxml.ok ? "passed" : "failed",
      powerpointOpen: parsed.ok ? "passed" : "failed",
      slidePngExport: exportOk ? "passed" : "failed",
      animations: "unverified",
      editability: "unverified",
    },
    diagnostics,
    elapsedMs: Date.now() - started,
  };
}
