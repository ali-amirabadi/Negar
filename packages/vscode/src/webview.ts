import { applyBidiToDeck } from "@negar/bidi";
import {
  collectLocalImageAssets,
  collectLogoAsset,
  createOsIncludeResolver,
  resolveDeckTheme,
} from "@negar/cli";
import {
  type Diagnostic,
  extractFrontmatter,
  hasErrors,
  layoutDeck,
  parseDeck,
  splitSlides,
  toSourceLines,
} from "@negar/core";
import { renderHtml } from "@negar/html";
import { highlightDeckCode } from "@negar/pptx";
import { DEFAULT_THEME_ID, themes } from "@negar/themes";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Determine which 0-based slide index contains `lineNumber1Based` using the exact
 * same frontmatter and code-fence-aware `splitSlides` logic as `@negar/core`.
 */
export function getSlideIndexAtLine(markdown: string, lineNumber1Based: number): number {
  const sourceLines = toSourceLines(markdown, "deck.md");
  const frontmatter = extractFrontmatter(sourceLines);
  const split = splitSlides(frontmatter.bodyLines, "deck.md");
  if (split.slides.length === 0) return 0;

  let matched = 0;
  for (let i = 0; i < split.slides.length; i += 1) {
    const slide = split.slides[i];
    if (!slide) continue;
    if (slide.location.line <= lineNumber1Based) {
      matched = i;
    } else {
      break;
    }
  }
  return matched;
}

/** Build a strict offline Content-Security-Policy header value for the preview Webview. */
export function buildWebviewCsp(nonce: string): string {
  return `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src data:;`;
}

const EXPORT_UI_CSS = `
.negar-export-wrap{position:relative;display:inline-flex;align-items:center}
.negar-export-menu{position:absolute;bottom:38px;left:50%;transform:translateX(-50%);display:none;flex-direction:column;gap:4px;min-width:110px;padding:6px;border-radius:10px;background:rgba(15,14,26,.96);border:1px solid rgba(255,255,255,.18);box-shadow:0 10px 28px rgba(0,0,0,.45);z-index:90}
.negar-export-menu.is-open{display:flex}
.negar-export-menu button{width:100%;text-align:center;border-radius:6px;padding:6px 10px;white-space:nowrap}
.negar-toast{position:fixed;bottom:62px;left:50%;transform:translateX(-50%);max-width:90vw;padding:8px 14px;border-radius:10px;background:rgba(15,14,26,.94);color:#faf7f2;font:500 12px/1.5 var(--font-fa);z-index:95;display:none;direction:rtl;text-align:center;border:1px solid rgba(255,255,255,.18)}
.negar-toast.is-open{display:block}
.negar-toast.is-error{background:rgba(153,27,27,.95);border-color:#fca5a5}
.negar-toast.is-ok{background:rgba(17,94,89,.95);border-color:#5eead4}
`;

const EXPORT_UI_HTML =
  `<div class="negar-export-wrap">` +
  `<button id="negar-export-btn" type="button" title="Export presentation">Export ▾</button>` +
  `<div id="negar-export-menu" class="negar-export-menu" role="menu">` +
  `<button type="button" data-export-fmt="pptx" role="menuitem">PPTX</button>` +
  `<button type="button" data-export-fmt="html" role="menuitem">HTML</button>` +
  `<button type="button" data-export-fmt="pdf" role="menuitem">PDF</button>` +
  `</div></div>`;

const EXPORT_BRIDGE_JS = `(() => {
  const api = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;
  const btn = document.getElementById("negar-export-btn");
  const menu = document.getElementById("negar-export-menu");
  const toast = document.getElementById("negar-toast");
  let toastTimer = null;

  function showToast(text, kind) {
    if (!toast) return;
    toast.textContent = text;
    toast.className = "negar-toast is-open " + (kind === "error" ? "is-error" : kind === "ok" ? "is-ok" : "");
    if (toastTimer) clearTimeout(toastTimer);
    if (kind !== "error") {
      toastTimer = setTimeout(() => { toast.classList.remove("is-open"); }, 4500);
    }
  }

  btn?.addEventListener("click", (e) => {
    e.stopPropagation();
    menu?.classList.toggle("is-open");
  });

  menu?.addEventListener("click", (e) => {
    e.stopPropagation();
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const fmt = target.dataset.exportFmt;
    if (!fmt) return;
    menu.classList.remove("is-open");
    showToast("Exporting " + fmt.toUpperCase() + "…", "info");
    api?.postMessage({ type: "export", format: fmt });
  });

  window.addEventListener("click", () => {
    menu?.classList.remove("is-open");
  });

  window.addEventListener("message", (e) => {
    const data = e.data;
    if (data && data.type === "exportStatus") {
      showToast(String(data.message || ""), data.ok ? "ok" : "error");
    }
  });
})();`;

/**
 * Inject strict CSP, nonces onto inline `<script>` tags, and optional VS Code Export controls
 * into `@negar/html` output so slide previews stay offline and never execute untrusted code.
 */
export function hardenDeckHtmlForWebview(
  deckHtml: string,
  nonce: string,
  options: { readonly enableExport?: boolean } = {},
): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${buildWebviewCsp(nonce)}">`;
  let out = deckHtml.replace("<head>", `<head>${cspMeta}`);
  out = out.replaceAll("<script>", `<script nonce="${nonce}">`);
  if (options.enableExport) {
    out = out.replace("</style>", `${EXPORT_UI_CSS}</style>`);
    out = out.replace("</nav>", `${EXPORT_UI_HTML}</nav>`);
    out = out.replace(
      "</body>",
      `<div id="negar-toast" class="negar-toast" role="status" aria-live="polite"></div>\n` +
        `<script nonce="${nonce}">${EXPORT_BRIDGE_JS}</script>\n</body>`,
    );
  }
  return out;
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

/**
 * Compile raw Markdown text from `DeckIR` (with Shiki syntax highlighting matching the CLI)
 * into a CSP-hardened offline Webview HTML string positioned at `initialSlide`.
 */
export async function renderLivePreviewHtml(
  markdown: string,
  opts: {
    readonly fileName: string;
    readonly rootDir?: string;
    readonly nonce: string;
    readonly initialSlide?: number;
    readonly highlight?: boolean;
  },
): Promise<LivePreviewResult> {
  const parsed = parseDeck(markdown, {
    file: opts.fileName,
    ...(opts.rootDir ? { includeResolver: createOsIncludeResolver(opts.rootDir) } : {}),
  });
  const diagnostics: Diagnostic[] = [...parsed.diagnostics];
  const theme = resolveDeckTheme(parsed.metadata.theme ?? DEFAULT_THEME_ID, themes, {
    ...(opts.rootDir ? { rootDir: opts.rootDir } : {}),
    entryFile: opts.fileName,
    diagnostics,
  });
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
  if (opts.rootDir) {
    const logoAsset = collectLogoAsset(
      parsed.metadata.logo,
      opts.rootDir,
      diagnostics,
      opts.fileName,
    );
    if (logoAsset) {
      assets.push(logoAsset);
    }
  }
  const bidi = applyBidiToDeck(parsed);
  let ir = layoutDeck(bidi, { theme, assets });
  const allDiags = [...ir.diagnostics, ...diagnostics];
  if (hasErrors(allDiags)) {
    return {
      html: buildPreviewErrorHtml(allDiags, opts.nonce),
      diagnostics: allDiags,
      hasErrors: true,
    };
  }

  if (opts.highlight !== false) {
    ir = await highlightDeckCode(ir);
  }

  const deckHtml = renderHtml(ir, {
    codeFont: theme.typography.codeFont,
    ...(opts.initialSlide !== undefined ? { initialSlide: opts.initialSlide } : {}),
  });
  return {
    html: hardenDeckHtmlForWebview(deckHtml, opts.nonce, { enableExport: true }),
    diagnostics: allDiags,
    hasErrors: false,
  };
}
