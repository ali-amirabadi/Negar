import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const SITE_DIR = resolve("out/site");
const shotArg = process.argv.find((a) => a.startsWith("--screenshots="));
const SCREENSHOT_DIR = shotArg ? resolve(shotArg.slice("--screenshots=".length)) : null;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function startStaticServer(): Promise<{
  server: ReturnType<typeof createServer>;
  baseUrl: string;
}> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const urlPath = (req.url ?? "/").split("?")[0] ?? "/";
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = resolve(SITE_DIR, rel);
      if (!filePath.startsWith(SITE_DIR) || !existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "content-type": MIME[extname(filePath)] ?? "application/octet-stream" });
      res.end(readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") throw new Error("Failed to bind static server");
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function run() {
  if (!existsSync(join(SITE_DIR, "index.html")) || !existsSync(join(SITE_DIR, "docs.html"))) {
    throw new Error("out/site is missing. Run `pnpm site:build` before running site-e2e.ts.");
  }
  if (SCREENSHOT_DIR) {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const externalRequests: string[] = [];
    const errors: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (!url.startsWith(baseUrl) && !url.startsWith("data:") && !url.startsWith("about:")) {
        externalRequests.push(url);
      }
    });
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });

    const widths = [375, 768, 1280, 1440];

    // 1. Landing page (01-landing)
    await page.goto(`${baseUrl}/index.html`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const bodyText = await page.textContent("body");
    assert.ok(bodyText?.includes("بنویس. کلیک به کلیک"), "Landing headline missing");
    assert.ok(
      await page.locator('a[href="https://github.com/ali-amirabadi/Negar/releases"]').count(),
      "Download CTA must link to GitHub Releases",
    );

    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 480 ? 812 : 900 });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      assert.equal(overflow, false, `Horizontal overflow on landing at ${width}px`);
      if (SCREENSHOT_DIR && (width === 375 || width === 1440)) {
        await page.screenshot({
          path: join(SCREENSHOT_DIR, `01-landing-${width}.png`),
          fullPage: width === 375,
        });
      }
    }

    // Test click timeline, theme toggle, and LTR/EN toggle
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.tl-dot[data-set-step="3"]').click();
    assert.equal(
      await page.locator('.tl-dot[data-set-step="3"]').getAttribute("aria-pressed"),
      "true",
    );
    await page.locator("#theme-toggle").click();
    assert.equal(await page.locator("body").getAttribute("data-theme"), "dark");
    await page.locator("#dir-toggle").click();
    assert.equal(await page.evaluate(() => document.documentElement.dir), "ltr");
    await page.locator("#theme-toggle").click();
    await page.locator("#dir-toggle").click();

    // 2. Docs page (05-docs)
    await page.goto(`${baseUrl}/docs.html`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      (await page.textContent("#lesson-first-deck"))?.includes("اولین ارائه در ۱۵ دقیقه"),
      "Default 15-minute docs lesson missing",
    );

    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 480 ? 812 : 900 });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      assert.equal(overflow, false, `Horizontal overflow on docs at ${width}px`);
      if (SCREENSHOT_DIR && (width === 375 || width === 1440)) {
        await page.screenshot({
          path: join(SCREENSHOT_DIR, `05-docs-${width}.png`),
          fullPage: width === 375,
        });
      }
    }

    // Test offline Ctrl+K search
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("#open-search").click();
    await page.locator("#search-input").fill("doctor");
    await page.waitForTimeout(100);
    const hits = await page.locator(".search-hit").count();
    assert.ok(hits >= 1, "Offline Ctrl+K search should find 'doctor' lesson");
    await page.locator(".search-hit").first().click();
    assert.ok(
      await page.locator("#lesson-doctor.is-active").count(),
      "Clicking search hit should open lesson",
    );

    assert.deepEqual(
      externalRequests,
      [],
      `External requests forbidden: ${externalRequests.join(", ")}`,
    );
    assert.deepEqual(errors, [], `Console/page errors found: ${errors.join("; ")}`);
    console.log(
      "site-e2e OK: 0 external requests, 0 errors, 0 horizontal overflow across 375/768/1280/1440.",
    );
  } finally {
    await browser.close();
    server.close();
  }
}

await run();
