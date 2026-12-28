import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  existingPaths: new Set<string>(),
  pdfWritten: true,
  pdfBytes: Buffer.from("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n"),
  execError: null as Error | null,
  playwrightLaunchError: false,
  routeUrls: [] as string[],
  evalCount: 2,
  browserClosed: false,
}));

vi.mock("node:fs", () => ({
  existsSync: (p: string) => state.existingPaths.has(p) || (state.pdfWritten && p.endsWith(".pdf")),
  mkdirSync: vi.fn(),
  mkdtempSync: () => "/tmp/negar-mock-pdf",
  readFileSync: () => state.pdfBytes,
  rmSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

vi.mock("node:child_process", () => ({
  execFile: (
    _cmd: string,
    _args: readonly string[],
    _opts: unknown,
    cb: (err: Error | null, stdout: string, stderr: string) => void,
  ) => {
    cb(state.execError, "", "");
  },
}));

import { exportWithSystemBrowser, findSystemBrowser } from "./pdf.ts";

const ORIGINAL_PLATFORM = process.platform;
const ORIGINAL_LOCALAPPDATA = process.env["LOCALAPPDATA"];

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
}

beforeEach(() => {
  state.existingPaths.clear();
  state.pdfWritten = true;
  state.pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n");
  state.execError = null;
  state.playwrightLaunchError = false;
  state.routeUrls = [];
  state.evalCount = 2;
  state.browserClosed = false;
});

afterEach(() => {
  setPlatform(ORIGINAL_PLATFORM);
  if (ORIGINAL_LOCALAPPDATA === undefined) {
    delete process.env["LOCALAPPDATA"];
  } else {
    process.env["LOCALAPPDATA"] = ORIGINAL_LOCALAPPDATA;
  }
  vi.doUnmock("playwright");
});

describe("@negar/cli pdf deterministic unit branches", () => {
  it("finds system browsers across win32, darwin, and linux and returns null when absent", () => {
    setPlatform("win32");
    process.env["LOCALAPPDATA"] = "C:\\Users\\Test\\AppData\\Local";
    expect(findSystemBrowser()).toBeNull();
    state.existingPaths.add("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
    expect(findSystemBrowser()).toBe("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");

    state.existingPaths.clear();
    delete process.env["LOCALAPPDATA"];
    expect(findSystemBrowser()).toBeNull();

    setPlatform("darwin");
    state.existingPaths.add("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
    expect(findSystemBrowser()).toBe(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    );

    state.existingPaths.clear();
    setPlatform("linux");
    state.existingPaths.add("/usr/bin/chromium");
    expect(findSystemBrowser()).toBe("/usr/bin/chromium");

    state.existingPaths.clear();
    expect(findSystemBrowser()).toBeNull();
  });

  it("handles missing output PDF and zero-page PDF counting in exportWithSystemBrowser", async () => {
    state.pdfWritten = false;
    const missing = await exportWithSystemBrowser("/fake/chrome", "<html><body></body></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.diagnostic.code).toBe("NEG-PDF-001");
      expect(missing.diagnostic.location.file).toBe("<input>");
    }

    state.pdfWritten = true;
    state.pdfBytes = Buffer.from("%PDF-1.4\n%%EOF\n");
    const zeroPages = await exportWithSystemBrowser("/fake/chrome", "<html><body></body></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
      steps: true,
    });
    expect(zeroPages.ok).toBe(true);
    if (zeroPages.ok) {
      expect(zeroPages.pageCount).toBe(0);
    }
  });

  it("exercises Playwright success, steps, route blocking, and missing-browser fallback", async () => {
    vi.resetModules();
    vi.doMock("playwright", () => ({
      chromium: {
        launch: async () => {
          if (state.playwrightLaunchError) {
            throw new Error("Executable doesn't exist");
          }
          return {
            newContext: async () => ({
              newPage: async () => {
                let routeHandler:
                  | ((route: {
                      request: () => { url: () => string };
                      abort: () => Promise<void>;
                      continue: () => Promise<void>;
                    }) => Promise<void>)
                  | null = null;
                return {
                  setViewportSize: async () => {},
                  route: async (_glob: string, handler: NonNullable<typeof routeHandler>) => {
                    routeHandler = handler;
                  },
                  setContent: async () => {
                    if (!routeHandler) return;
                    for (const url of state.routeUrls) {
                      await routeHandler({
                        request: () => ({ url: () => url }),
                        abort: async () => {},
                        continue: async () => {},
                      });
                    }
                  },
                  evaluate: async () => state.evalCount,
                  pdf: async () => Uint8Array.from(state.pdfBytes),
                };
              },
            }),
            close: async () => {
              state.browserClosed = true;
            },
          };
        },
      },
    }));
    const mod = await import("./pdf.ts");

    state.routeUrls = ["data:image/png;base64,AAAA", "about:blank"];
    state.evalCount = 3;
    const okNoSteps = await mod.exportPdfFromHtml("<html></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
    });
    expect(okNoSteps.ok).toBe(true);
    if (okNoSteps.ok) expect(okNoSteps.pageCount).toBe(3);
    expect(state.browserClosed).toBe(true);

    state.browserClosed = false;
    const okSteps = await mod.exportPdfFromHtml("<html></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
      steps: true,
      file: "steps.md",
    });
    expect(okSteps.ok).toBe(true);
    expect(state.browserClosed).toBe(true);

    state.routeUrls = ["https://example.invalid/font.woff2"];
    state.browserClosed = false;
    const blocked = await mod.exportPdfFromHtml("<html></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
      file: "ext.md",
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.diagnostic.code).toBe("NEG-PDF-002");
      expect(blocked.diagnostic.message).toContain("https://example.invalid/font.woff2");
    }
    expect(state.browserClosed).toBe(true);

    // Playwright launch fails and no system browser exists -> clear NEG-PDF-001 guidance.
    state.playwrightLaunchError = true;
    setPlatform("linux");
    const none = await mod.exportPdfFromHtml("<html></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
    });
    expect(none.ok).toBe(false);
    if (!none.ok) {
      expect(none.diagnostic.code).toBe("NEG-PDF-001");
      expect(none.diagnostic.suggestion).toContain("playwright install chromium");
    }

    // Playwright launch fails and system browser exists -> fallback succeeds.
    state.existingPaths.add("/usr/bin/google-chrome");
    const fallback = await mod.exportPdfFromHtml("<html><body></body></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
      file: "fb.md",
    });
    expect(fallback.ok).toBe(true);
    if (fallback.ok) {
      expect(fallback.pageCount).toBe(1);
    }
  });

  it("falls back when playwright import throws", async () => {
    vi.resetModules();
    vi.doMock("playwright", () => {
      throw new Error("module not found");
    });
    const mod = await import("./pdf.ts");
    setPlatform("linux");
    state.existingPaths.clear();
    const res = await mod.exportPdfFromHtml("<html></html>", {
      widthIn: 13.333,
      heightIn: 7.5,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.diagnostic.code).toBe("NEG-PDF-001");
    }
  });
});
