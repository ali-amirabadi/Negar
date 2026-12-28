import { describe, expect, it } from "vitest";
import {
  buildPreviewErrorHtml,
  buildWebviewCsp,
  getSlideIndexAtLine,
  hardenDeckHtmlForWebview,
  renderLivePreviewHtml,
} from "./webview.ts";

describe("vscode webview helpers", () => {
  it("enforces strict CSP, nonces, and optional Export button/popover injection", () => {
    const nonce = "abc123def456";
    const csp = buildWebviewCsp(nonce);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("img-src data:");
    expect(csp).toContain(`script-src 'nonce-${nonce}'`);

    const hardened = hardenDeckHtmlForWebview(
      "<!doctype html><html><head><style></style></head><body><nav></nav><script>1</script></body></html>",
      nonce,
      { enableExport: true },
    );
    expect(hardened).toContain('http-equiv="Content-Security-Policy"');
    expect(hardened).toContain(`<script nonce="${nonce}">`);
    expect(hardened).toContain('id="negar-export-btn"');
    expect(hardened).toContain('data-export-fmt="pptx"');
    expect(hardened).toContain('data-export-fmt="html"');
    expect(hardened).toContain('data-export-fmt="pdf"');
    expect(hardened).toContain('id="negar-toast"');
  });

  it("maps editor cursor line to exact 0-based slide index respecting frontmatter and code fences", () => {
    const md = `---
title: تست
---

# اسلاید اول

\`\`\`md
---
not a break
---
\`\`\`

---

## اسلاید دوم

متن

---

## اسلاید سوم
`;
    expect(getSlideIndexAtLine(md, 1)).toBe(0);
    expect(getSlideIndexAtLine(md, 5)).toBe(0);
    expect(getSlideIndexAtLine(md, 9)).toBe(0);
    expect(getSlideIndexAtLine(md, 15)).toBe(1);
    expect(getSlideIndexAtLine(md, 17)).toBe(1);
    expect(getSlideIndexAtLine(md, 21)).toBe(2);
  });

  it("renders Shiki-highlighted offline previews with initialSlide and escapes errors safely", async () => {
    const ok = await renderLivePreviewHtml(
      "---\ndigits: persian\n---\n\n## سلام\n\nفرمول $\\frac{1}{2}$ و قیمت $5 تا $10\n\n---\n\n```java\nint x = 1; // عدد\n```\n",
      {
        fileName: "demo.md",
        nonce: "n1",
        initialSlide: 1,
        highlight: true,
      },
    );
    expect(ok.hasErrors).toBe(false);
    expect(ok.html).toContain('http-equiv="Content-Security-Policy"');
    expect(ok.html).toContain('<script nonce="n1">');
    expect(ok.html).toContain("<math");
    expect(ok.html).toContain('"initialSlide":1');
    expect(ok.html).toContain('id="negar-counter" dir="ltr"');
    expect(ok.html).toContain('id="negar-export-btn"');
    // Shiki syntax color emitted inside code block.
    expect(ok.html).toMatch(/style="color:#[0-9A-Fa-f]{6}"/);

    const bad = await renderLivePreviewHtml("---\ntheme: [unclosed\n---\n# Hi", {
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

    const darkPreview = await renderLivePreviewHtml(
      "---\ntheme: negar-dark\n---\n\n## تاریک\n\n```python\ndef f(x): # توضیح\n    return x\n```\n",
      {
        fileName: "dark.md",
        rootDir: process.cwd(),
        nonce: "n4",
        highlight: true,
      },
    );
    expect(darkPreview.hasErrors).toBe(false);
    expect(darkPreview.html).toContain("#0F0E1A");
    expect(darkPreview.html).toMatch(/style="color:#[0-9A-Fa-f]{6}"/);

    // Unknown/text fence skips Shiki loading; `highlight: false` leaves tokens plain.
    const plainCode = await renderLivePreviewHtml(
      "## کد ساده\n\n```text\nhello\n```\n\n```unknownlang\nfoo\n```\n",
      { fileName: "plain.md", nonce: "n5", highlight: true },
    );
    expect(plainCode.hasErrors).toBe(false);
    const noHl = await renderLivePreviewHtml("```java\nint a = 1;\n```\n", {
      fileName: "nohl.md",
      nonce: "n6",
      highlight: false,
    });
    expect(noHl.hasErrors).toBe(false);

    // P2-2: guillemets, Jalali date, and slide/author variables render inside live preview.
    const typo = await renderLivePreviewHtml(
      "---\ntitle: <<نگار>>\nauthor: تیم نگار\ndate: jalali:2026-12-28\ndigits: persian\n---\n\n## اسلاید {{slide}} از {{total}}\n\nمتن <<مهم>> توسط {{author}} — {{date}}\n",
      { fileName: "typo.md", nonce: "n7", highlight: false },
    );
    expect(typo.hasErrors).toBe(false);
    expect(typo.html).toContain("«مهم»");
    expect(typo.html).toContain("۷ دی ۱۴۰۵");
    expect(typo.html).toContain("تیم نگار");
    expect(typo.html).toContain("اسلاید ۱ از ۱");

    // P2-3: header, footer, local PNG logo, and RTL/LTR progress bar inside live preview.
    const chromePreview = await renderLivePreviewHtml(
      "---\nheader: درس\nfooter: اسلاید {{slide}}/{{total}}\nlogo: ./examples/assets/mock-logo.png\nprogressBar: true\ndigits: persian\n---\n\n# عنوان {.title-slide}\n\n---\n\n## دوم\n\n---\n\n## سوم {dir=ltr}\n",
      {
        fileName: "chrome.md",
        rootDir: process.cwd(),
        nonce: "n8",
        highlight: false,
      },
    );
    expect(chromePreview.hasErrors).toBe(false);
    expect(chromePreview.html).toContain("negar-header");
    expect(chromePreview.html).toContain("negar-footer");
    expect(chromePreview.html).toContain("data:image/png;base64,");
    expect(chromePreview.html).toContain('data-dir="rtl"');
    expect(chromePreview.html).toContain('data-dir="ltr"');
    expect(chromePreview.html).toContain("right:0;width:66.67%");
    expect(chromePreview.html).toContain("left:0;width:100.00%");
  });
});
