import { applyBidiToDeck } from "@negar/bidi";
import { collectLocalImageAssets, createOsIncludeResolver } from "@negar/cli";
import { type Diagnostic, hasErrors, layoutDeck, parseDeck } from "@negar/core";
import { renderHtml } from "@negar/html";
import { DEFAULT_THEME_ID, getTheme } from "@negar/themes";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Build a strict offline Content-Security-Policy header value for the preview Webview. */
export function buildWebviewCsp(nonce: string): string {
  return `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src data:;`;
}

/**
 * Inject strict CSP and nonces onto inline `<script>` tags in `@negar/html` output
 * so slide previews never execute untrusted code or access the network.
 */
export function hardenDeckHtmlForWebview(deckHtml: string, nonce: string): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${buildWebviewCsp(nonce)}">`;
  const withCsp = deckHtml.replace("<head>", `<head>${cspMeta}`);
  return withCsp.replaceAll("<script>", `<script nonce="${nonce}">`);
}

/** Render a safe RTL diagnostic card inside the Webview when a deck fails to compile. */
export function buildPreviewErrorHtml(diagnostics: readonly Diagnostic[], nonce: string): string {
  const items = diagnostics
    .map(
      (d) =>
        `<li><strong>${escapeHtml(d.code)}</strong> (${escapeHtml(d.location.file ?? "deck.md")}:${d.location.line}:${d.location.column}): ${escapeHtml(d.message)}<div class="hint">${escapeHtml(d.suggestion)}</div></li>`,
    )
    .join("");
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${buildWebviewCsp(nonce)}">
<style>
  body { font-family: "Vazirmatn", "Segoe UI", sans-serif; background: #1E1B4B; color: #FAF7F2; padding: 24px; line-height: 1.7; }
  h1 { font-size: 18px; color: #F5A524; margin-bottom: 12px; }
  ul { padding-inline-start: 20px; }
  li { margin-bottom: 10px; }
  .hint { color: #CBD5E1; font-size: 13px; }
</style>
</head>
<body>
  <h1>خطا در پیش‌نمایش ارائه</h1>
  <ul>${items}</ul>
</body>
</html>`;
}

export interface LivePreviewResult {
  readonly html: string;
  readonly diagnostics: Diagnostic[];
  readonly hasErrors: boolean;
}

/** Compile raw Markdown text directly from `DeckIR` into a CSP-hardened offline Webview HTML string. */
export function renderLivePreviewHtml(
  markdown: string,
  opts: {
    readonly fileName: string;
    readonly rootDir?: string;
    readonly nonce: string;
  },
): LivePreviewResult {
  const parsed = parseDeck(markdown, {
    file: opts.fileName,
    ...(opts.rootDir ? { includeResolver: createOsIncludeResolver(opts.rootDir) } : {}),
  });
  const diagnostics: Diagnostic[] = [...parsed.diagnostics];
  const theme = getTheme(parsed.metadata.theme ?? DEFAULT_THEME_ID) ?? getTheme(DEFAULT_THEME_ID);
  if (!theme) {
    return {
      html: buildPreviewErrorHtml(diagnostics, opts.nonce),
      diagnostics,
      hasErrors: true,
    };
  }
  const assets = opts.rootDir
    ? collectLocalImageAssets(parsed.slides, opts.rootDir, diagnostics)
    : [];
  const bidi = applyBidiToDeck(parsed);
  const ir = layoutDeck(bidi, { theme, assets });
  const allDiags = [...ir.diagnostics, ...diagnostics];
  if (hasErrors(allDiags)) {
    return {
      html: buildPreviewErrorHtml(allDiags, opts.nonce),
      diagnostics: allDiags,
      hasErrors: true,
    };
  }
  const deckHtml = renderHtml(ir, { codeFont: theme.typography.codeFont });
  return {
    html: hardenDeckHtmlForWebview(deckHtml, opts.nonce),
    diagnostics: allDiags,
    hasErrors: false,
  };
}
