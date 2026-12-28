import { describe, expect, it } from "vitest";
import {
  exportPdfFromHtml,
  exportWithSystemBrowser,
  findExternalResourceUrls,
  findSystemBrowser,
} from "./pdf.ts";

describe("@negar/cli pdf system browser fallback", () => {
  it("blocks external resource URLs with NEG-PDF-002 before launching a browser", async () => {
    const html =
      '<!doctype html><html><body><img src="https://example.invalid/a.png"/></body></html>';
    expect(findExternalResourceUrls(html)).toHaveLength(1);
    expect(
      findExternalResourceUrls('<link rel="stylesheet" href="https://fonts.example.com/a.css">'),
    ).toHaveLength(1);
    expect(findExternalResourceUrls('<script src="//cdn.example.com/a.js"></script>')).toHaveLength(
      1,
    );
    const res = await exportWithSystemBrowser("nonexistent-browser", html, {
      widthIn: 13.333,
      heightIn: 7.5,
      file: "ext.md",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.diagnostic.code).toBe("NEG-PDF-002");
    }
  });

  it("returns NEG-PDF-001 when system browser executable fails", async () => {
    const html = "<!doctype html><html><body><p>ok</p></body></html>";
    const res = await exportWithSystemBrowser("definitely-missing-negar-browser", html, {
      widthIn: 13.333,
      heightIn: 7.5,
      file: "miss.md",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.diagnostic.code).toBe("NEG-PDF-001");
    }
  });

  it("renders a real vector PDF via system Edge/Chrome when present (zero Playwright dependency)", async () => {
    const sys = findSystemBrowser();
    if (!sys) {
      expect(sys).toBeNull();
      return;
    }
    const html =
      '<!doctype html><html dir="rtl"><body><div class="negar-stage"><section class="negar-slide"><h1>سلام</h1></section></div></body></html>';
    const res = await exportWithSystemBrowser(sys, html, {
      widthIn: 13.333,
      heightIn: 7.5,
      steps: false,
      file: "sys.md",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(Buffer.from(res.bytes.subarray(0, 7)).toString("ascii")).toMatch(/^%PDF-1\./);
      expect(res.pageCount).toBeGreaterThanOrEqual(1);
    }
  }, 30_000);

  it("renders multi-page step PDFs and blocks external URLs via exportPdfFromHtml and system browser", async () => {
    const stepHtml =
      '<!doctype html><html><head><style>@media print{.negar-slide{page-break-after:always;break-after:page}.negar-slide:last-child{page-break-after:auto;break-after:auto}}</style></head><body><div class="negar-stage"><section class="negar-slide"><div data-anim-id="a">1</div></section></div><script id="negar-deck-data" type="application/json">{"schedules":[[{"autoStart":false,"effects":[{"targetId":"a"}]}]]}</script></body></html>';
    const sys = findSystemBrowser();
    if (!sys) {
      expect(sys).toBeNull();
      return;
    }

    const viaPw = await exportPdfFromHtml(stepHtml, {
      widthIn: 13.333,
      heightIn: 7.5,
      steps: true,
      file: "pw.md",
    });
    expect(viaPw.ok).toBe(true);
    if (viaPw.ok) expect(viaPw.pageCount).toBe(2);

    const viaPwExt = await exportPdfFromHtml(
      '<!doctype html><html><body><img src="https://example.invalid/x.png"/></body></html>',
      { widthIn: 13.333, heightIn: 7.5, file: "pw-ext.md" },
    );
    expect(viaPwExt.ok).toBe(false);
    if (!viaPwExt.ok) expect(viaPwExt.diagnostic.code).toBe("NEG-PDF-002");

    // Also verify `steps: true` produces 2 real PDF pages via system browser fallback.
    const viaSysSteps = await exportWithSystemBrowser(sys, stepHtml, {
      widthIn: 13.333,
      heightIn: 7.5,
      steps: true,
      file: "sys-steps.md",
    });
    expect(viaSysSteps.ok).toBe(true);
    if (viaSysSteps.ok) expect(viaSysSteps.pageCount).toBe(2);
  }, 60_000);
});
