import { describe, expect, it } from "vitest";
import {
  buildPreviewErrorHtml,
  buildWebviewCsp,
  hardenDeckHtmlForWebview,
  renderLivePreviewHtml,
} from "./webview.ts";

describe("vscode webview helpers", () => {
  it("enforces strict CSP and nonces on inline preview scripts", () => {
    const nonce = "abc123def456";
    const csp = buildWebviewCsp(nonce);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("img-src data:");
    expect(csp).toContain(`script-src 'nonce-${nonce}'`);

    const hardened = hardenDeckHtmlForWebview(
      "<!doctype html><html><head></head><body><script>1</script></body></html>",
      nonce,
    );
    expect(hardened).toContain('http-equiv="Content-Security-Policy"');
    expect(hardened).toContain(`<script nonce="${nonce}">`);
  });

  it("renders valid Markdown previews offline and escapes errors safely", () => {
    const ok = renderLivePreviewHtml("## سلام\n\nفرمول $\\frac{1}{2}$ و قیمت $5 تا $10\n", {
      fileName: "demo.md",
      nonce: "n1",
    });
    expect(ok.hasErrors).toBe(false);
    expect(ok.html).toContain('http-equiv="Content-Security-Policy"');
    expect(ok.html).toContain('<script nonce="n1">');
    expect(ok.html).toContain("<math");
    expect(ok.html).toContain("۵");

    const bad = renderLivePreviewHtml("---\ntheme: [unclosed\n---\n# Hi", {
      fileName: "<xss>.md",
      nonce: "n2",
    });
    expect(bad.hasErrors).toBe(true);
    expect(bad.html).toContain("خطا در پیش‌نمایش ارائه");
    expect(bad.html).not.toContain("<xss>");
    expect(bad.html).toContain("&lt;xss&gt;");

    const errHtml = buildPreviewErrorHtml(
      [
        {
          code: "NEG-PARSE-001",
          severity: "error",
          message: "<script>alert(1)</script>",
          location: { line: 2, column: 3 },
          suggestion: "Fix YAML",
        },
      ],
      "n3",
    );
    expect(errHtml).not.toContain("<script>alert(1)</script>");
    expect(errHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(errHtml).toContain("deck.md:2:3");

    const darkPreview = renderLivePreviewHtml("---\ntheme: negar-dark\n---\n\n## تاریک\n", {
      fileName: "dark.md",
      rootDir: process.cwd(),
      nonce: "n4",
    });
    expect(darkPreview.hasErrors).toBe(false);
    expect(darkPreview.html).toContain("#0F0E1A");
  });
});
