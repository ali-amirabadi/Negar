import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildDeck,
  buildPowerPointVerifyScript,
  encodePowerShellCommand,
  parseVerifyScriptOutput,
  VERIFY_JSON_PREFIX,
  verifyPptx,
} from "./index.ts";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("@negar/cli verify", () => {
  it("encodes PowerShell scripts as UTF-16LE base64 and keeps user paths out of source text", () => {
    const script = buildPowerPointVerifyScript();
    expect(script).toContain("$env:NEGAR_VERIFY_PPTX");
    expect(script).toContain("$env:NEGAR_VERIFY_OUT");
    expect(script).toContain("$env:NEGAR_VERIFY_WIDTH");
    expect(script).toContain("if (-not $alreadyRunning)");
    expect(script).toContain("$app.Presentations.Count -eq 0");
    expect(script).toContain(VERIFY_JSON_PREFIX);
    const encoded = encodePowerShellCommand(script);
    expect(Buffer.from(encoded, "base64").toString("utf16le")).toBe(script);
  });

  it("parses JSON marker output even when PowerShell CLIXML noise is present", () => {
    const stdout = [
      "#< CLIXML",
      `${VERIFY_JSON_PREFIX}{"ok":true,"version":"16.0","slideCount":2,"widthPt":960,"heightPt":540,"alreadyRunning":true,"closedOurPresentation":true,"quitApp":false,"slides":[{"index":1,"pngPath":"C:\\\\tmp\\\\slide-01.png","widthPx":1280,"heightPx":720,"bytes":1234},{"index":2,"pngPath":"C:\\\\tmp\\\\slide-02.png","widthPx":1280,"heightPx":720,"bytes":5678}],"error":null}`,
      "<Objs></Objs>",
    ].join("\n");
    const parsed = parseVerifyScriptOutput(stdout);
    expect(parsed?.ok).toBe(true);
    expect(parsed?.alreadyRunning).toBe(true);
    expect(parsed?.quitApp).toBe(false);
    expect(parsed?.slides).toHaveLength(2);
    expect(parseVerifyScriptOutput("no marker here")).toBeNull();
    expect(parseVerifyScriptOutput(`${VERIFY_JSON_PREFIX}{broken`)).toBeNull();
  });

  it("rejects missing files, invalid timeout, and invalid width with NEG-VERIFY-002", async () => {
    const missing = await verifyPptx(join(makeTempDir("negar-v-"), "missing.pptx"));
    expect(missing.ok).toBe(false);
    expect(missing.diagnostics[0]?.code).toBe("NEG-VERIFY-002");
    expect(missing.checks.animations).toBe("unverified");
    expect(missing.checks.editability).toBe("unverified");

    const badTimeout = await verifyPptx("any.pptx", { timeoutMs: 100 });
    expect(badTimeout.ok).toBe(false);
    expect(badTimeout.diagnostics[0]?.code).toBe("NEG-VERIFY-002");

    const badWidth = await verifyPptx("any.pptx", { widthPx: 9999 });
    expect(badWidth.ok).toBe(false);
    expect(badWidth.diagnostics[0]?.code).toBe("NEG-VERIFY-002");
  });

  it("detects corrupt PPTX via OOXML preflight and supports --no-com and non-Windows warning", async () => {
    const dir = makeTempDir("negar-v-");
    const badPath = join(dir, "corrupt.pptx");
    writeFileSync(badPath, "not a zip archive", "utf8");

    const badRes = await verifyPptx(badPath, { platform: "win32" });
    expect(badRes.ok).toBe(false);
    expect(badRes.checks.ooxmlStructure).toBe("failed");
    expect(badRes.checks.powerpointOpen).toBe("skipped");
    expect(badRes.diagnostics.some((d) => d.code === "NEG-VERIFY-005")).toBe(true);

    const mdPath = join(dir, "deck.md");
    writeFileSync(mdPath, "# سلام\n\nمتن ساده", "utf8");
    const built = await buildDeck(mdPath, { formats: ["pptx"], outDir: dir, noHighlight: true });
    expect(built.hasErrors).toBe(false);
    const pptxPath = built.outputs[0]?.path ?? "";

    const noCom = await verifyPptx(pptxPath, { noCom: true });
    expect(noCom.ok).toBe(true);
    expect(noCom.checks.ooxmlStructure).toBe("passed");
    expect(noCom.checks.powerpointOpen).toBe("skipped");
    expect(noCom.checks.animations).toBe("unverified");
    expect(noCom.checks.editability).toBe("unverified");

    const linuxRes = await verifyPptx(pptxPath, { platform: "linux" });
    expect(linuxRes.ok).toBe(true);
    expect(linuxRes.checks.powerpointOpen).toBe("unverified");
    expect(linuxRes.diagnostics.some((d) => d.code === "NEG-VERIFY-001")).toBe(true);
  });

  it("reports successful COM verification via temp copy and preserves honest unverified labels", async () => {
    const dir = makeTempDir("negar-v-");
    const mdPath = join(dir, "ارائه تست.md");
    writeFileSync(mdPath, "# سلام\n\n---\n\n## اسلاید دوم\n\nمتن", "utf8");
    const built = await buildDeck(mdPath, { formats: ["pptx"], outDir: dir, noHighlight: true });
    const pptxPath = built.outputs[0]?.path ?? "";
    const originalBytes = readFileSync(pptxPath);
    let seenTempPath = "";

    const res = await verifyPptx(pptxPath, {
      platform: "win32",
      outDir: join(dir, "png"),
      listPowerPointPids: () => [4242],
      comRunner: async (req) => {
        seenTempPath = req.tempPptxPath;
        return {
          exitCode: 0,
          timedOut: false,
          stderr: "",
          stdout: `${VERIFY_JSON_PREFIX}${JSON.stringify({
            ok: true,
            version: "16.0",
            slideCount: 2,
            widthPt: 960,
            heightPt: 540,
            alreadyRunning: true,
            closedOurPresentation: true,
            quitApp: false,
            slides: [
              {
                index: 1,
                pngPath: join(req.outDir, "slide-01.png"),
                widthPx: 1280,
                heightPx: 720,
                bytes: 100,
              },
              {
                index: 2,
                pngPath: join(req.outDir, "slide-02.png"),
                widthPx: 1280,
                heightPx: 720,
                bytes: 200,
              },
            ],
            error: null,
          })}`,
        };
      },
    });

    expect(seenTempPath).not.toBe(pptxPath);
    expect(existsSync(seenTempPath)).toBe(false);
    expect(readFileSync(pptxPath).equals(originalBytes)).toBe(true);
    expect(res.ok).toBe(true);
    expect(res.powerpoint.alreadyRunning).toBe(true);
    expect(res.powerpoint.quitApp).toBe(false);
    expect(res.checks.powerpointOpen).toBe("passed");
    expect(res.checks.slidePngExport).toBe("passed");
    expect(res.checks.animations).toBe("unverified");
    expect(res.checks.editability).toBe("unverified");
  });

  it("on timeout kills ONLY newly spawned POWERPNT PIDs and never pre-existing user PIDs", async () => {
    const dir = makeTempDir("negar-v-");
    const mdPath = join(dir, "deck.md");
    writeFileSync(mdPath, "# سلام", "utf8");
    const built = await buildDeck(mdPath, { formats: ["pptx"], outDir: dir, noHighlight: true });
    const pptxPath = built.outputs[0]?.path ?? "";

    const killed: number[] = [];
    let calls = 0;
    const res = await verifyPptx(pptxPath, {
      platform: "win32",
      timeoutMs: 1_500,
      listPowerPointPids: () => {
        calls += 1;
        return calls === 1 ? [1111] : [1111, 2222];
      },
      killPid: (pid) => {
        killed.push(pid);
        return true;
      },
      comRunner: async () => ({
        exitCode: null,
        stdout: "",
        stderr: "",
        timedOut: true,
      }),
    });

    expect(res.ok).toBe(false);
    expect(res.powerpoint.timedOut).toBe(true);
    expect(killed).toEqual([2222]);
    expect(res.diagnostics[0]?.code).toBe("NEG-VERIFY-003");
    expect(res.diagnostics[0]?.message).toContain("1500 ms");
  });

  it("handles COM open errors, spawn errors, missing JSON output, and --force-com on corrupt PPTX", async () => {
    const dir = makeTempDir("negar-v-");
    const corrupt = join(dir, "bad.pptx");
    writeFileSync(corrupt, "garbage", "utf8");

    const forced = await verifyPptx(corrupt, {
      platform: "win32",
      forceCom: true,
      listPowerPointPids: () => [],
      comRunner: async () => ({
        exitCode: 0,
        timedOut: false,
        stderr: "",
        stdout: `${VERIFY_JSON_PREFIX}${JSON.stringify({
          ok: false,
          alreadyRunning: false,
          closedOurPresentation: false,
          quitApp: true,
          slides: [],
          error: "PowerPoint could not read input.pptx.",
        })}`,
      }),
    });
    expect(forced.ok).toBe(false);
    expect(forced.powerpoint.attempted).toBe(true);
    expect(forced.checks.powerpointOpen).toBe("failed");
    expect(forced.diagnostics.some((d) => d.code === "NEG-VERIFY-004")).toBe(true);

    const mdPath = join(dir, "ok.md");
    writeFileSync(mdPath, "# سلام", "utf8");
    const built = await buildDeck(mdPath, { formats: ["pptx"], outDir: dir, noHighlight: true });
    const pptxPath = built.outputs[0]?.path ?? "";

    const spawnErr = await verifyPptx(pptxPath, {
      platform: "win32",
      listPowerPointPids: () => [],
      comRunner: async () => ({
        exitCode: null,
        stdout: "",
        stderr: "",
        timedOut: false,
        spawnError: "ENOENT",
      }),
    });
    expect(spawnErr.ok).toBe(false);
    expect(spawnErr.diagnostics[0]?.code).toBe("NEG-VERIFY-004");

    const noJson = await verifyPptx(pptxPath, {
      platform: "win32",
      listPowerPointPids: () => [],
      comRunner: async () => ({
        exitCode: 1,
        stdout: "noise",
        stderr: "COM failure",
        timedOut: false,
      }),
    });
    expect(noJson.ok).toBe(false);
    expect(noJson.diagnostics[0]?.code).toBe("NEG-VERIFY-004");
  });

  it("exposes `negar verify --no-com --json` from the built CLI binary", async () => {
    const cliJs = resolve(import.meta.dirname, "..", "dist", "cli.js");
    if (!existsSync(cliJs)) return;
    const dir = makeTempDir("negar-v-cli-");
    const mdPath = join(dir, "deck.md");
    writeFileSync(mdPath, "# تست CLI\n\nمتن نمونه", "utf8");
    const built = await buildDeck(mdPath, { formats: ["pptx"], outDir: dir, noHighlight: true });
    const pptxPath = built.outputs[0]?.path ?? "";

    const proc = spawnSync(process.execPath, [cliJs, "verify", pptxPath, "--no-com", "--json"], {
      encoding: "utf8",
    });
    expect(proc.status).toBe(0);
    const parsed = JSON.parse(proc.stdout) as { ok: boolean; checks: { animations: string } };
    expect(parsed.ok).toBe(true);
    expect(parsed.checks.animations).toBe("unverified");
  });
});
