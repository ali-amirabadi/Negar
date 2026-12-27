import { createDiagnostic, type Diagnostic } from "@negar/core";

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

/**
 * Render an offline single-file Negar HTML presentation to a vector PDF buffer
 * using Playwright Chromium. Aborts any non-local (`http:`, `https:`, etc.) network
 * request so PDF export stays strictly offline.
 */
export async function exportPdfFromHtml(
  html: string,
  options: PdfExportOptions,
): Promise<PdfExportResult> {
  const file = options.file ?? "<input>";
  let playwrightMod: {
    chromium: {
      launch: (opts?: { headless?: boolean }) => Promise<{
        newContext: () => Promise<{
          newPage: () => Promise<{
            setViewportSize: (size: { width: number; height: number }) => Promise<void>;
            route: (
              url: string,
              handler: (route: {
                request: () => { url: () => string };
                abort: () => Promise<void>;
                continue: () => Promise<void>;
              }) => Promise<void>,
            ) => Promise<void>;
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
  };

  try {
    playwrightMod = (await import("playwright")) as unknown as typeof playwrightMod;
  } catch (err) {
    return {
      ok: false,
      diagnostic: createDiagnostic(
        "NEG-PDF-001",
        "error",
        `Playwright is required for PDF export but could not be loaded: ${String(err)}.`,
        { file, line: 1, column: 1 },
        "Install Playwright and Chromium with: pnpm add -D playwright && pnpm exec playwright install chromium",
      ),
    };
  }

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
  } catch (err) {
    return {
      ok: false,
      diagnostic: createDiagnostic(
        "NEG-PDF-001",
        "error",
        `Failed to render PDF via Playwright Chromium: ${String(err)}.`,
        { file, line: 1, column: 1 },
        "Ensure Chromium is installed with: pnpm exec playwright install chromium",
      ),
    };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
