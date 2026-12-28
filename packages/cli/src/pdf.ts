import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { createDiagnostic, type Diagnostic } from "@negar/core";

const execFileAsync = promisify(execFile);

export interface PdfExportOptions {
  readonly widthIn: number;
  readonly heightIn: number;
  readonly steps?: boolean;
  readonly file?: string;
}

export type PdfExportResult =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly pageCount: number }
  | { readonly ok: false; readonly diagnostic: Diagnostic };

export type PdfExporter = (html: string, options: PdfExportOptions) => Promise<PdfExportResult>;

const EXPAND_STEPS_SCRIPT = `(() => {
  const dataEl = document.getElementById("negar-deck-data");
  const deckData = dataEl ? JSON.parse(dataEl.textContent || "{}") : {};
  const schedules = deckData.schedules || [];
  const stage = document.querySelector(".negar-stage");
  if (!stage) return 0;
  const originals = Array.from(stage.querySelectorAll(".negar-slide"));
  const frag = document.createDocumentFragment();
  let count = 0;

  for (let i = 0; i < originals.length; i++) {
    const slide = originals[i];
    const groups = schedules[i] || [];
    const startStep = groups.length > 0 && groups[0].autoStart ? 1 : 0;
    const endStep = groups.length;
    for (let s = startStep; s <= endStep; s++) {
      const clone = slide.cloneNode(true);
      clone.classList.add("is-active");
      clone.classList.remove("is-entering");
      const allAnim = Array.from(clone.querySelectorAll("[data-anim-id]"));
      for (const el of allAnim) {
        el.dataset.animState = "hidden";
        el.removeAttribute("data-anim-effect");
        el.classList.remove("is-run");
        el.style.animationDuration = "";
      }
      for (let g = 0; g < s && g < groups.length; g++) {
        for (const eff of groups[g].effects || []) {
          const target = clone.querySelector('[data-anim-id="' + CSS.escape(eff.targetId) + '"]');
          if (target) target.dataset.animState = "visible";
        }
      }
      frag.appendChild(clone);
      count += 1;
    }
  }

  stage.replaceChildren(frag);
  document.body.classList.add("negar-pdf-step-mode");
  return count;
})()`;

const COUNT_SLIDES_SCRIPT = `document.querySelectorAll(".negar-slide").length`;

const EXTERNAL_RESOURCE_RE =
  /<(?:img|script|iframe|embed|source|video|audio)\b[^>]*\bsrc\s*=\s*["']?(https?:|\/\/)|<link\b[^>]*\bhref\s*=\s*["']?(https?:|\/\/)/gi;

/** Detect external (`http://`, `https://`, protocol-relative) resource URLs inside HTML. */
export function findExternalResourceUrls(html: string): string[] {
  const hits: string[] = [];
  for (const match of html.matchAll(EXTERNAL_RESOURCE_RE)) {
    const raw = match[0];
    if (raw) hits.push(raw.slice(0, 120));
  }
  return hits;
}

/** Locate a system-installed Chromium-based browser (Edge, Chrome, or Chromium). */
export function findSystemBrowser(): string | null {
  const candidates: string[] = [];
  if (process.platform === "win32") {
    const localAppData = process.env["LOCALAPPDATA"] ?? "";
    candidates.push(
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      ...(localAppData
        ? [
            join(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"),
            join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
          ]
        : []),
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/microsoft-edge",
      "/snap/bin/chromium",
    );
  }
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

function countPdfPages(bytes: Uint8Array): number {
  const latin = Buffer.from(bytes).toString("latin1");
  const matches = latin.match(/\/Type\s*\/Page(?![sA-Za-z])/g);
  return matches ? matches.length : 0;
}

/** Export offline HTML using a system-installed Chromium browser (used inside standalone `.vsix`). */
export async function exportWithSystemBrowser(
  browserPath: string,
  html: string,
  options: PdfExportOptions,
): Promise<PdfExportResult> {
  const file = options.file ?? "<input>";
  const external = findExternalResourceUrls(html);
  if (external.length > 0) {
    return {
      ok: false,
      diagnostic: createDiagnostic(
        "NEG-PDF-002",
        "error",
        `Blocked external network request(s) during offline PDF export: ${external.join(", ")}.`,
        { file, line: 1, column: 1 },
        "Embed all images and assets locally inside the deck directory so PDF export runs offline.",
      ),
    };
  }

  const tempDir = mkdtempSync(join(tmpdir(), "negar-syspdf-"));
  try {
    const htmlPath = join(tempDir, "deck.html");
    const pdfPath = join(tempDir, "deck.pdf");
    const profileDir = join(tempDir, "profile");
    mkdirSync(profileDir, { recursive: true });

    const preparedHtml = options.steps
      ? html.replace("</body>", `<script>${EXPAND_STEPS_SCRIPT}</script>\n</body>`)
      : html;
    writeFileSync(htmlPath, preparedHtml, "utf8");

    const args = [
      "--headless=new",
      "--disable-gpu",
      "--no-pdf-header-footer",
      "--host-resolver-rules=MAP * ~NOTFOUND",
      `--user-data-dir=${profileDir}`,
      `--print-to-pdf=${pdfPath}`,
      ...(process.platform === "linux" ? ["--no-sandbox"] : []),
      pathToFileURL(htmlPath).href,
    ];

    await execFileAsync(browserPath, args, { timeout: 60_000 });
    if (!existsSync(pdfPath)) {
      throw new Error(`Browser exited without writing PDF output (${browserPath}).`);
    }
    const bytes = readFileSync(pdfPath);
    return { ok: true, bytes, pageCount: countPdfPages(bytes) };
  } catch (err) {
    return {
      ok: false,
      diagnostic: createDiagnostic(
        "NEG-PDF-001",
        "error",
        `Failed to render PDF via system browser (${browserPath}): ${String(err)}.`,
        { file, line: 1, column: 1 },
        "Ensure Microsoft Edge, Google Chrome, or Playwright Chromium is installed and accessible.",
      ),
    };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Render an offline single-file Negar HTML presentation to a vector PDF buffer.
 *
 * 1. Uses Playwright Chromium when available (strict `page.route` blocking + `--pdf-steps`).
 * 2. Falls back to a system-installed Microsoft Edge / Google Chrome / Chromium executable
 *    (so installed `.vsix` packages export PDF with zero repository `node_modules`) while
 *    enforcing offline isolation (`--host-resolver-rules=MAP * ~NOTFOUND` + URL pre-check).
 * 3. Returns a clear `NEG-PDF-001` error with install instructions if neither is available.
 */
interface PlaywrightRoute {
  request: () => { url: () => string };
  abort: () => Promise<void>;
  continue: () => Promise<void>;
}

interface PlaywrightModule {
  chromium: {
    launch: (opts?: { headless?: boolean }) => Promise<{
      newContext: () => Promise<{
        newPage: () => Promise<{
          setViewportSize: (size: { width: number; height: number }) => Promise<void>;
          route: (url: string, handler: (route: PlaywrightRoute) => Promise<void>) => Promise<void>;
          setContent: (content: string, opts?: { waitUntil?: "load" }) => Promise<void>;
          evaluate: <T>(expression: string) => Promise<T>;
          pdf: (opts: {
            width: string;
            height: string;
            printBackground: boolean;
            preferCSSPageSize: boolean;
          }) => Promise<Uint8Array>;
        }>;
      }>;
      close: () => Promise<void>;
    }>;
  };
}

async function tryLoadPlaywright(): Promise<PlaywrightModule | null> {
  try {
    return (await import("playwright")) as unknown as PlaywrightModule;
  } catch {
    return null;
  }
}

export async function exportPdfFromHtml(
  html: string,
  options: PdfExportOptions,
): Promise<PdfExportResult> {
  const file = options.file ?? "<input>";
  const playwrightMod = await tryLoadPlaywright();

  if (playwrightMod) {
    const widthPx = Math.max(100, Math.round(options.widthIn * 96));
    const heightPx = Math.max(100, Math.round(options.heightIn * 96));
    const blockedUrls: string[] = [];

    let browser: Awaited<ReturnType<typeof playwrightMod.chromium.launch>> | null = null;
    try {
      browser = await playwrightMod.chromium.launch({ headless: true });
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.setViewportSize({ width: widthPx, height: heightPx });

      await page.route("**/*", async (route) => {
        const url = route.request().url();
        if (url.startsWith("data:") || url.startsWith("about:")) {
          await route.continue();
          return;
        }
        blockedUrls.push(url);
        await route.abort();
      });

      await page.setContent(html, { waitUntil: "load" });

      if (blockedUrls.length > 0) {
        return {
          ok: false,
          diagnostic: createDiagnostic(
            "NEG-PDF-002",
            "error",
            `Blocked external network request(s) during offline PDF export: ${blockedUrls.join(", ")}.`,
            { file, line: 1, column: 1 },
            "Embed all images and assets locally inside the deck directory so PDF export runs offline.",
          ),
        };
      }

      const pageCount = options.steps
        ? await page.evaluate<number>(EXPAND_STEPS_SCRIPT)
        : await page.evaluate<number>(COUNT_SLIDES_SCRIPT);

      const bytes = await page.pdf({
        width: `${options.widthIn}in`,
        height: `${options.heightIn}in`,
        printBackground: true,
        preferCSSPageSize: true,
      });

      return { ok: true, bytes, pageCount };
    } catch {
      // Playwright package exists, but Chromium binary may be missing; try system browser next.
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  const systemBrowser = findSystemBrowser();
  if (systemBrowser) {
    return exportWithSystemBrowser(systemBrowser, html, options);
  }

  return {
    ok: false,
    diagnostic: createDiagnostic(
      "NEG-PDF-001",
      "error",
      "PDF export requires Microsoft Edge, Google Chrome, or Playwright Chromium, none of which were found.",
      { file, line: 1, column: 1 },
      "Install Google Chrome or Microsoft Edge, or run: npx playwright install chromium",
    ),
  };
}
