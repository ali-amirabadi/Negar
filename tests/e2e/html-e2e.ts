/// <reference lib="dom" />
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { applyBidiToDeck, LRI, PDI } from "../../packages/bidi/dist/index.js";
import {
  DEFAULT_SLIDE_SIZES,
  layoutDeck,
  parseDeck,
  type ThemeTokens,
} from "../../packages/core/dist/index.js";
import { renderHtml } from "../../packages/html/dist/index.js";

const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const LIGHT_THEME: ThemeTokens = {
  id: "negar-light",
  name: "Negar Light",
  mode: "light",
  slideSize: DEFAULT_SLIDE_SIZES["16:9"],
  colors: {
    background: "#FAF7F2",
    surface: "#FFFFFF",
    surfaceAlt: "#F1ECE4",
    ink: "#1E1B4B",
    inkMuted: "#5B587A",
    primary: "#6D4AFF",
    secondary: "#14B8A6",
    accent: "#F5A524",
    border: "#DDD6CC",
    codeBackground: "#1E1B4B",
    codeBorder: "#312E81",
    codeInk: "#F8FAFC",
    tableHeaderBg: "#1E1B4B",
    tableHeaderInk: "#FFFFFF",
    tableStripeBg: "#F4F0E9",
    error: "#DC2626",
    warning: "#D97706",
  },
  typography: {
    persianFont: "Vazirmatn",
    latinFont: "Sora",
    codeFont: "Courier New",
    codeFontAdvanceRatio: 0.6001,
    titleSizePt: 38,
    subtitleSizePt: 20,
    headingSizePt: 26,
    bodySizePt: 18,
    codeSizePt: 14,
    tableSizePt: 14,
    captionSizePt: 12,
    lineHeight: 1.4,
    codeLineHeight: 1.45,
  },
  codePalette: {
    background: "#1E1B4B",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C084FC",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#38BDF8",
    operator: "#F472B6",
    punctuation: "#CBD5E1",
  },
  spacing: {
    marginTopIn: 0.6,
    marginRightIn: 0.7,
    marginBottomIn: 0.6,
    marginLeftIn: 0.7,
    gapIn: 0.25,
    boxPaddingIn: 0.25,
    bulletIndentIn: 0.35,
    cornerRadiusIn: 0.08,
  },
  rtlMirror: true,
};

interface NegarWindowState {
  slideIndex: number;
  slideCount: number;
  clickStep: number;
  totalSteps: number;
}

async function getState(page: import("playwright").Page): Promise<NegarWindowState> {
  return page.evaluate(() => {
    const win = window as unknown as { __negarState?: NegarWindowState };
    if (!win.__negarState) {
      throw new Error("window.__negarState is not initialized");
    }
    return win.__negarState;
  });
}

async function getAnimStates(page: import("playwright").Page, selector: string): Promise<string[]> {
  return page
    .locator(selector)
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-anim-state") ?? "none"));
}

async function getAnimEffects(
  page: import("playwright").Page,
  selector: string,
): Promise<string[]> {
  return page
    .locator(selector)
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-anim-effect") ?? ""));
}

function isShown(state: string | undefined): boolean {
  return state === "entering" || state === "visible";
}

async function main(): Promise<void> {
  const samplePath = resolve("examples/stop3-sample.md");
  const sampleMd = readFileSync(samplePath, "utf8");
  const combinedMd = `${sampleMd.trimEnd()}

---

## ۴. آزمایش ایزوله‌ی BiDi و تصویر آفلاین

ساختار std::vector<int> با پیچیدگی O(n log n) در حالت آفلاین

![نمودار](./fig.png)
`;

  const ir = layoutDeck(applyBidiToDeck(parseDeck(combinedMd, { file: "e2e-sample.md" })), {
    theme: LIGHT_THEME,
    assets: [
      {
        id: "fig-1",
        sourcePath: "./fig.png",
        mimeType: "image/png",
        bytes: TINY_PNG,
        widthPx: 1,
        heightPx: 1,
      },
    ],
  });
  const html = renderHtml(ir);

  const tmpDir = mkdtempSync(join(tmpdir(), "negar-html-e2e-"));
  const htmlFile = join(tmpDir, "deck.html");
  writeFileSync(htmlFile, html, "utf8");

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    const externalRequests: string[] = [];
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (/^https?:\/\//i.test(url)) {
        externalRequests.push(url);
        await route.abort();
        return;
      }
      await route.continue();
    });

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });

    // Slide 1 initial state (RTL deck, 5 slides total)
    let state = await getState(page);
    assert.equal(state.slideIndex, 0);
    assert.equal(state.slideCount, 5);

    // RTL advance via ArrowLeft -> Slide 2 (bullets with click/with/after + delay/duration)
    await page.keyboard.press("ArrowLeft");
    state = await getState(page);
    assert.equal(state.slideIndex, 1);
    assert.equal(state.clickStep, 0);
    assert.equal(state.totalSteps, 2);

    const s2Items = '.negar-slide[data-index="1"] .negar-li';
    assert.deepEqual(await getAnimStates(page, s2Items), ["hidden", "hidden", "hidden", "hidden"]);

    // Click 1 on Slide 2: bullet 1 starts immediately (float-bottom),
    // bullet 2 (with, delay 200ms) is hidden initially, bullet 3 (after 400ms -> 1100ms) hidden.
    await page.keyboard.press("Space");
    let s2States = await getAnimStates(page, s2Items);
    assert.ok(isShown(s2States[0]), `expected bullet 1 active, got ${s2States[0]}`);
    assert.equal(s2States[1], "hidden", "bullet 2 should wait 200ms");
    assert.equal(s2States[2], "hidden", "bullet 3 should wait until 1100ms");
    assert.equal(s2States[3], "hidden", "bullet 4 waits for click 2");
    assert.equal((await getAnimEffects(page, s2Items))[0], "float-bottom");

    // Wait ~400ms: bullet 2 is now entering/visible; bullet 3 must still be hidden.
    await page.waitForTimeout(400);
    s2States = await getAnimStates(page, s2Items);
    assert.ok(isShown(s2States[1]), `expected bullet 2 active at ~400ms, got ${s2States[1]}`);
    assert.equal(s2States[2], "hidden", "bullet 3 must still be hidden before 1100ms");
    assert.equal(s2States[3], "hidden");

    // Wait ~1000ms (total ~1400ms): bullet 3 (fly-left) is now entering/visible.
    await page.waitForTimeout(1000);
    s2States = await getAnimStates(page, s2Items);
    assert.ok(isShown(s2States[2]), `expected bullet 3 active at ~1400ms, got ${s2States[2]}`);
    assert.equal(s2States[3], "hidden", "bullet 4 still waits for click 2");

    // Click 2 on Slide 2: bullet 4 (appear) becomes visible immediately.
    await page.keyboard.press("Space");
    s2States = await getAnimStates(page, s2Items);
    assert.equal(s2States[3], "visible");

    // Verify no horizontal overflow on Slide 2.
    const s2Overflow = await page
      .locator('.negar-slide[data-index="1"]')
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    assert.equal(s2Overflow, false, "Slide 2 must have no horizontal overflow");

    // Advance to Slide 3: code card + 3 Persian inline comments animate together as one group.
    await page.keyboard.press("Space");
    state = await getState(page);
    assert.equal(state.slideIndex, 2);

    const s3Card = page.locator('.negar-slide[data-index="2"] .negar-code-card');
    const s3Comments = page.locator('.negar-slide[data-index="2"] .negar-comment');
    assert.equal(await s3Comments.count(), 3);
    assert.equal(await s3Card.getAttribute("data-anim-state"), "hidden");
    const preClickVis = await s3Comments.evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).visibility),
    );
    assert.deepEqual(preClickVis, ["hidden", "hidden", "hidden"]);

    await page.keyboard.press("Space");
    assert.ok(
      isShown((await s3Card.getAttribute("data-anim-state")) ?? undefined),
      "code card should start animating on click 1",
    );
    assert.equal(await s3Card.getAttribute("data-anim-effect"), "float-bottom");
    await page.waitForTimeout(850);
    assert.equal(await s3Card.getAttribute("data-anim-state"), "visible");
    const postClickVis = await s3Comments.evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).visibility),
    );
    assert.deepEqual(postClickVis, ["visible", "visible", "visible"]);

    // Advance to Slide 4: fly-right + appear(with) + fade-down(after=0.5s -> 1300ms) + fade(click 2).
    await page.keyboard.press("Space");
    state = await getState(page);
    assert.equal(state.slideIndex, 3);
    const s4Items = '.negar-slide[data-index="3"] .negar-li';
    assert.deepEqual(await getAnimStates(page, s4Items), ["hidden", "hidden", "hidden", "hidden"]);

    await page.keyboard.press("Space");
    let s4States = await getAnimStates(page, s4Items);
    let s4Effects = await getAnimEffects(page, s4Items);
    assert.ok(isShown(s4States[0]), "Slide 4 bullet 1 active");
    // `fly-right` moves rightward, so its IR origin (`from`) is `"left"`.
    assert.equal(s4Effects[0], "fly-left");
    assert.equal(s4States[1], "visible", "Slide 4 bullet 2 (appear with) immediately visible");
    assert.equal(s4States[2], "hidden", "Slide 4 bullet 3 waits until 1300ms");
    assert.equal(s4States[3], "hidden", "Slide 4 bullet 4 waits for click 2");

    await page.waitForTimeout(1500);
    s4States = await getAnimStates(page, s4Items);
    s4Effects = await getAnimEffects(page, s4Items);
    assert.ok(isShown(s4States[2]), `Slide 4 bullet 3 active at ~1500ms, got ${s4States[2]}`);
    assert.equal(s4Effects[2], "float-top");
    assert.equal(s4States[3], "hidden");

    await page.keyboard.press("Space");
    s4States = await getAnimStates(page, s4Items);
    s4Effects = await getAnimEffects(page, s4Items);
    assert.ok(isShown(s4States[3]), "Slide 4 bullet 4 active on click 2");
    assert.equal(s4Effects[3], "fade");

    // Advance to Slide 5: ADR-0002 LRI/PDI isolates + offline embedded PNG data URI.
    await page.keyboard.press("Space");
    state = await getState(page);
    assert.equal(state.slideIndex, 4);
    const s5Text = await page.locator('.negar-slide[data-index="4"]').textContent();
    assert.ok(
      s5Text?.includes(`${LRI}std::vector<int>${PDI}`),
      "Slide 5 must preserve Unicode LRI/PDI isolates",
    );
    const imgInfo = await page
      .locator('.negar-slide[data-index="4"] img.negar-image')
      .evaluate((img: HTMLImageElement) => ({
        src: img.getAttribute("src") ?? "",
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
    assert.ok(imgInfo.src.startsWith("data:image/png;base64,"));
    assert.equal(imgInfo.complete, true);
    assert.equal(imgInfo.naturalWidth, 1);

    const s5Overflow = await page
      .locator('.negar-slide[data-index="4"]')
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    assert.equal(s5Overflow, false, "Slide 5 must have no horizontal overflow");

    // Verify slide counter direction isolation and Persian digits (`۵ / ۵`).
    const counterInfo = await page.locator("#negar-counter").evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        text: el.textContent,
        dir: el.getAttribute("dir"),
        computedDir: style.direction,
        bidi: style.unicodeBidi,
      };
    });
    assert.equal(counterInfo.dir, "ltr", "Slide counter must isolate direction as LTR");
    assert.equal(counterInfo.computedDir, "ltr", "Slide counter computed direction must be LTR");
    assert.equal(counterInfo.bidi, "isolate", "Slide counter must use unicode-bidi: isolate");
    assert.equal(
      counterInfo.text,
      "۵ / ۵",
      `Expected Persian counter '۵ / ۵', got '${counterInfo.text}'`,
    );

    // Multi-viewport scaling, aspect ratio, and centering test (regression for half-screen clipping).
    const viewports = [
      { width: 1280, height: 720 },
      { width: 640, height: 720 },
      { width: 400, height: 800 },
      { width: 1280, height: 360 },
      { width: 320, height: 500 },
    ];
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      const rect = await page.locator(".negar-stage").evaluate((el) => {
        const r = el.getBoundingClientRect();
        return {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      });
      assert.ok(
        rect.width > 100 && rect.height > 50,
        `Stage collapsed at ${vp.width}x${vp.height}`,
      );
      assert.ok(
        rect.left >= -1.5 &&
          rect.top >= -1.5 &&
          rect.right <= vp.width + 1.5 &&
          rect.bottom <= vp.height + 1.5,
        `Stage clipped at ${vp.width}x${vp.height}: ${JSON.stringify(rect)}`,
      );
      const ratio = rect.width / rect.height;
      assert.ok(
        Math.abs(ratio - 16 / 9) < 0.03,
        `Aspect ratio drifted at ${vp.width}x${vp.height}: ${ratio}`,
      );
      const centerXDiff = Math.abs((rect.left + rect.right) / 2 - vp.width / 2);
      const centerYDiff = Math.abs((rect.top + rect.bottom) / 2 - vp.height / 2);
      assert.ok(
        centerXDiff <= 2 && centerYDiff <= 2,
        `Stage not centered at ${vp.width}x${vp.height}: dx=${centerXDiff}, dy=${centerYDiff}`,
      );
    }

    // Verify programmatic gotoSlide API and message bridge (`۱ / ۵` on slide 0).
    await page.evaluate(() => {
      const win = window as unknown as { __negarGoToSlide?: (idx: number) => void };
      win.__negarGoToSlide?.(0);
    });
    assert.equal(await page.locator("#negar-counter").textContent(), "۱ / ۵");

    assert.deepEqual(externalRequests, [], "Offline HTML must make zero external requests");
    assert.deepEqual(consoleErrors, [], "Offline HTML must emit zero console errors");
    assert.deepEqual(pageErrors, [], "Offline HTML must emit zero page errors");

    console.log(
      "HTML E2E OK: 5 slides, offline file://, 0 external requests, counter, multi-viewport scaling, timing & grouping verified.",
    );

    // P2-4 extra layouts E2E: interactive TOC jump, local full-bleed PNG data URI, zero horizontal overflow.
    const p24MdPath = resolve("examples/p2-4-layouts-sample.md");
    const p24Md = readFileSync(p24MdPath, "utf8");
    const p24Ir = layoutDeck(
      applyBidiToDeck(parseDeck(p24Md, { file: "p2-4-layouts-sample.md" })),
      {
        theme: LIGHT_THEME,
        assets: [
          {
            id: "deck-logo",
            sourcePath: "./assets/mock-logo.png",
            mimeType: "image/png",
            bytes: readFileSync(resolve("examples/assets/mock-logo.png")),
            widthPx: 180,
            heightPx: 60,
          },
          {
            id: "asset-1",
            sourcePath: "./assets/mock-hero.png",
            mimeType: "image/png",
            bytes: readFileSync(resolve("examples/assets/mock-hero.png")),
            widthPx: 640,
            heightPx: 480,
          },
        ],
      },
    );
    const p24HtmlFile = join(tmpDir, "p24.html");
    writeFileSync(p24HtmlFile, renderHtml(p24Ir), "utf8");
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(pathToFileURL(p24HtmlFile).href, { waitUntil: "load" });
    await page.evaluate(() => {
      const win = window as unknown as { __negarGoToSlide?: (idx: number) => void };
      win.__negarGoToSlide?.(1);
    });
    await page.locator('.negar-slide[data-index="1"] a.negar-slide-link').first().click();
    const afterToc = await getState(page);
    assert.equal(afterToc.slideIndex, 2, "TOC click must jump to slide index 2");
    assert.equal(await page.locator("#negar-counter").textContent(), "۳ / ۱۱");
    const fbImgSrc = await page
      .locator('.negar-slide[data-index="4"] img.negar-image')
      .getAttribute("src");
    assert.ok(
      fbImgSrc?.startsWith("data:image/png;base64,"),
      "full-bleed hero must be inline data URI",
    );
    for (let idx = 0; idx < 11; idx += 1) {
      const ovf = await page
        .locator(`.negar-slide[data-index="${idx}"]`)
        .evaluate((el) => el.scrollWidth > el.clientWidth);
      assert.equal(ovf, false, `P2-4 slide ${idx + 1} must have no horizontal overflow`);
    }
    assert.deepEqual(externalRequests, [], "P2-4 HTML must make zero external requests");
    assert.deepEqual(consoleErrors, [], "P2-4 HTML must emit zero console errors");
    assert.deepEqual(pageErrors, [], "P2-4 HTML must emit zero page errors");
    console.log(
      "P2-4 HTML E2E OK: 11 slides, TOC click jump, local full-bleed PNG & zero overflow verified.",
    );
  } finally {
    await browser.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
