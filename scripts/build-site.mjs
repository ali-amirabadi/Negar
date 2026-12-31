#!/usr/bin/env node
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBidiToDeck } from "../packages/bidi/dist/index.js";
import { buildDeck } from "../packages/cli/dist/index.js";
import { layoutDeck, parseDeck } from "../packages/core/dist/index.js";
import { renderHtml } from "../packages/html/dist/index.js";
import { buildDesignTokensCss, getTheme } from "../packages/themes/dist/index.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(REPO_ROOT, "out", "site");
const RELEASES_URL = "https://github.com/ali-amirabadi/Negar/releases";
const REPO_URL = "https://github.com/ali-amirabadi/Negar";

const HERO_MARKDOWN = `---
theme: negar-light
---
## مرتب‌سازی ادغامی

- آرایه را نصف می‌کنیم {anim=fade click}
- هر نیمه را بازگشتی مرتب می‌کنیم {anim=fade click}
- دو نیمه‌ی مرتب را ادغام می‌کنیم {anim=fade click}

$T(n) = 2T(n/2) + n$
`;

const MATH_MARKDOWN = `---
theme: negar-light
---
## رابطه‌ی بازگشتی و پیچیدگی

در روش تقسیم و حل، کار هر سطح برابر $O(n)$ است: {anim=fade click}

$$T(n) = 2T(n/2) + \\Theta(n) \\implies T(n) = \\Theta(n \\log n)$$
`;

const MERMAID_MARKDOWN = `---
theme: negar-light
---
## فلوچارت تصمیم‌گیری

::: mermaid
flowchart TD
  Start["دریافت ورودی"] --> Check{"معتبر است؟"}
  Check -->|"بله"| Ok["تولید خروجی"]
  Check -->|"خیر"| Err["گزارش خطا"]
:::
`;

function escapeHtml(raw) {
  return String(raw)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function compileDemoHtml(markdown, themeId, initialStep = 2, outPath) {
  const theme = getTheme(themeId);
  if (!theme) throw new Error(`Missing theme: ${themeId}`);
  const parsed = parseDeck(markdown, { file: "demo.md" });
  const bidi = applyBidiToDeck(parsed);
  const ir = layoutDeck(bidi, { theme });
  let html = renderHtml(ir, { codeFont: "JetBrains Mono" });

  // Inject local offline webfonts + compact embed styling so the slide fills the 16:9 card cleanly
  // and keeps upcoming click items subtly dimmed (matching UI_SPEC).
  const fontCss = `
@font-face{font-family:"Vazirmatn";font-weight:400;src:url("../fonts/Vazirmatn-Regular.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Vazirmatn";font-weight:500;src:url("../fonts/Vazirmatn-Medium.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Vazirmatn";font-weight:700;src:url("../fonts/Vazirmatn-Bold.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Vazirmatn";font-weight:800;src:url("../fonts/Vazirmatn-ExtraBold.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Sora";font-weight:600;src:url("../fonts/sora-latin-600-normal.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Sora";font-weight:700;src:url("../fonts/sora-latin-700-normal.woff2") format("woff2");font-display:swap}
@font-face{font-family:"JetBrains Mono";font-weight:400;src:url("../fonts/jetbrains-mono-latin-400-normal.woff2") format("woff2");font-display:swap}
@font-face{font-family:"JetBrains Mono";font-weight:600;src:url("../fonts/jetbrains-mono-latin-600-normal.woff2") format("woff2");font-display:swap}
html,body{margin:0;padding:0;overflow:hidden!important;background:transparent!important}
.negar-viewport{width:100vw!important;height:100vh!important;padding:0!important;background:transparent!important;overflow:hidden!important}
.negar-stage{border-radius:0!important;box-shadow:none!important;border-top:6px solid #6D4AFF!important}
.negar-controls,.negar-notes{display:none!important}
[data-anim-hidden="true"],[data-anim-state="hidden"],.negar-anim-pending{opacity:.22!important;visibility:visible!important;transform:none!important;transition:opacity 180ms ease!important}
`;
  const initScript = `<script>
window.addEventListener("load", () => {
  try {
    if (typeof window.__negarSetStep === "function") {
      window.__negarSetStep(0, ${initialStep});
    }
  } catch (_) {}
});
</script>`;
  html = html.replace("</style>", `${fontCss}</style>`).replace("</body>", `${initScript}</body>`);
  writeFileSync(outPath, html, "utf8");
}

function copyAssets() {
  const fontsOut = join(OUT_DIR, "fonts");
  const assetsOut = join(OUT_DIR, "assets");
  const demosOut = join(OUT_DIR, "demos");
  mkdirSync(fontsOut, { recursive: true });
  mkdirSync(assetsOut, { recursive: true });
  mkdirSync(demosOut, { recursive: true });

  const fontCopies = [
    ["assets/fonts/vazirmatn/Vazirmatn-Regular.woff2", "fonts/Vazirmatn-Regular.woff2"],
    ["assets/fonts/vazirmatn/Vazirmatn-Medium.woff2", "fonts/Vazirmatn-Medium.woff2"],
    ["assets/fonts/vazirmatn/Vazirmatn-Bold.woff2", "fonts/Vazirmatn-Bold.woff2"],
    ["assets/fonts/vazirmatn/Vazirmatn-ExtraBold.woff2", "fonts/Vazirmatn-ExtraBold.woff2"],
    ["assets/fonts/sora/sora-latin-600-normal.woff2", "fonts/sora-latin-600-normal.woff2"],
    ["assets/fonts/sora/sora-latin-700-normal.woff2", "fonts/sora-latin-700-normal.woff2"],
    [
      "assets/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2",
      "fonts/jetbrains-mono-latin-400-normal.woff2",
    ],
    [
      "assets/fonts/jetbrains-mono/jetbrains-mono-latin-600-normal.woff2",
      "fonts/jetbrains-mono-latin-600-normal.woff2",
    ],
    ["assets/fonts/vazirmatn/OFL.txt", "fonts/Vazirmatn-OFL.txt"],
    ["assets/fonts/sora/OFL.txt", "fonts/Sora-OFL.txt"],
    ["assets/fonts/jetbrains-mono/OFL.txt", "fonts/JetBrainsMono-OFL.txt"],
    ["assets/brand/negar-logo.svg", "assets/negar-logo.svg"],
  ];

  for (const [srcRel, dstRel] of fontCopies) {
    const src = join(REPO_ROOT, srcRel);
    if (!existsSync(src)) {
      throw new Error(`Required static site asset missing: ${srcRel}`);
    }
    cpSync(src, join(OUT_DIR, dstRel));
  }

  const licensesSummary = [
    "Negar Offline Site — Bundled Font Licenses",
    "==========================================",
    "",
    "1. Vazirmatn (v33.003) — SIL Open Font License 1.1: ./Vazirmatn-OFL.txt",
    "2. Sora (@fontsource/sora@5.1.1, upstream sora-xor/sora-font) — SIL Open Font License 1.1: ./Sora-OFL.txt",
    "3. JetBrains Mono (@fontsource/jetbrains-mono@5.1.1) — SIL Open Font License 1.1: ./JetBrainsMono-OFL.txt",
    "",
    "Zero external CDN requests are made by this site.",
    "",
  ].join("\n");
  writeFileSync(join(fontsOut, "LICENSES.txt"), licensesSummary, "utf8");
}

function buildSharedCss() {
  const tokenCss = buildDesignTokensCss();
  return `${tokenCss}
@font-face{font-family:"Vazirmatn";font-weight:400;src:url("./fonts/Vazirmatn-Regular.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Vazirmatn";font-weight:500;src:url("./fonts/Vazirmatn-Medium.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Vazirmatn";font-weight:700;src:url("./fonts/Vazirmatn-Bold.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Vazirmatn";font-weight:800;src:url("./fonts/Vazirmatn-ExtraBold.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Sora";font-weight:600;src:url("./fonts/sora-latin-600-normal.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Sora";font-weight:700;src:url("./fonts/sora-latin-700-normal.woff2") format("woff2");font-display:swap}
@font-face{font-family:"JetBrains Mono";font-weight:400;src:url("./fonts/jetbrains-mono-latin-400-normal.woff2") format("woff2");font-display:swap}
@font-face{font-family:"JetBrains Mono";font-weight:600;src:url("./fonts/jetbrains-mono-latin-600-normal.woff2") format("woff2");font-display:swap}

:root{
  --bg: var(--negar-bg);
  --surface: var(--negar-surface);
  --fg: var(--negar-fg);
  --muted: var(--negar-fg-muted);
  --border: var(--negar-line);
  --saffron-text: var(--negar-saffron-text);
  --editor-bg: var(--negar-night);
  --editor-fg: #ECEAF8;
  --editor-line-num: #8C88AD;
  --shadow: 0 28px 68px rgba(30, 27, 75, 0.16);
}
body[data-theme="dark"]{
  --bg: var(--negar-night);
  --surface: var(--negar-panel-dark);
  --fg: #ECEAF8;
  --muted: #9B97B8;
  --border: var(--negar-line-dark);
  --saffron-text: #FBBF24;
  --shadow: 0 28px 68px rgba(0, 0, 0, 0.5);
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{max-width:100%;overflow-x:hidden;background:var(--bg);color:var(--fg);font-family:"Vazirmatn",system-ui,sans-serif;font-size:15px;line-height:1.8}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
:focus-visible{outline:3px solid var(--negar-violet);outline-offset:2px}
.en{font-family:"Sora","Vazirmatn",sans-serif;direction:ltr;unicode-bidi:isolate}
.mono{font-family:"JetBrains Mono","Vazirmatn",monospace;unicode-bidi:isolate;direction:ltr;display:inline-block}
.skip-link{position:absolute;inset-block-start:-100px;inset-inline-start:16px;background:var(--negar-violet);color:#fff;padding:8px 14px;border-radius:10px;z-index:100}
.skip-link:focus{inset-block-start:12px}

.topbar{height:64px;padding:0 24px;border-bottom:1px solid var(--border);background:var(--bg);display:flex;align-items:center;gap:14px;position:sticky;top:0;z-index:40}
.brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:21px;white-space:nowrap}
.brand img{width:32px;height:32px;display:block}
.spacer{flex:1}
.nav-links{display:flex;align-items:center;gap:18px;font-weight:500}
.nav-links a:hover{color:var(--negar-violet)}
.icon-btn{padding:6px 10px;border-radius:var(--negar-radius-btn);border:1px solid var(--border);font-size:13px;font-weight:700;white-space:nowrap;transition:background var(--negar-motion-fast) ease}
.icon-btn:hover{background:rgba(109,74,255,0.08)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:var(--negar-radius-btn);padding:9px 20px;font-weight:700;font-size:15px;border:1.5px solid transparent;white-space:nowrap;transition:transform var(--negar-motion-fast) ease,background var(--negar-motion-fast) ease}
.btn-primary{background:var(--negar-violet);color:#fff}
.btn-primary:hover{background:#5B39E8}
.btn-secondary{background:var(--surface);color:var(--fg);border-color:var(--border)}
.btn-secondary:hover{border-color:var(--negar-violet)}

.hero{padding:48px 24px 0;text-align:center;max-width:980px;margin:0 auto}
.hero h1{font-size:clamp(32px,4.5vw,52px);font-weight:800;line-height:1.4;letter-spacing:-0.02em}
.hero h1 .accent{color:var(--negar-violet)}
.hero p{color:var(--muted);font-size:clamp(16px,2vw,19px);margin-top:12px;max-width:680px;margin-inline:auto}
.hero-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:12px;margin-top:24px}

.demo-wrap{max-width:1160px;margin:40px auto 32px;padding:0 24px}
.demo-frame{display:grid;grid-template-columns:minmax(0,0.95fr) minmax(0,1.15fr);border-radius:var(--negar-radius-frame);overflow:hidden;border:1px solid var(--border);box-shadow:var(--shadow);background:var(--surface)}
.editor-pane{background:var(--editor-bg);color:var(--editor-fg);padding:20px 10px;font-size:13px;min-width:0}
.code-row{display:flex;align-items:center;gap:10px;min-height:34px;padding:3px 12px;border-radius:6px;color:var(--editor-fg)}
.code-row.is-active{background:rgba(109,74,255,0.28)}
.line-num{width:22px;flex:none;color:var(--editor-line-num);font-family:"Sora",monospace;font-size:12px;text-align:center;user-select:none}
.line-text{flex:1;min-width:0;font-family:"JetBrains Mono","Vazirmatn",monospace;color:var(--editor-fg);white-space:pre-wrap;overflow-wrap:anywhere}
.tok-muted{color:#9B97B8}
.tok-key{color:#7FE3D5}
.tok-head{color:#C4B5FD;font-weight:600}
.tok-math{color:#7FE3D5}

.preview-pane{background:var(--surface);padding:28px 24px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:22px;min-width:0}
.slide-box{width:100%;max-width:620px;aspect-ratio:16/9;border-radius:8px;overflow:hidden;border:1px solid var(--border);box-shadow:0 14px 36px rgba(15,14,26,0.16);background:var(--negar-paper)}
body[data-theme="dark"] .slide-box{background:var(--negar-night)}
.slide-box iframe{width:100%;height:100%;border:0;display:block}

.click-badge{width:22px;height:22px;border-radius:50%;display:inline-grid;place-items:center;border:2px solid var(--negar-saffron);color:#FBBF24;font-weight:800;font-size:11px;flex:none;margin-inline-start:auto}
.click-badge.on{background:var(--negar-saffron);color:var(--negar-night)}
.timeline{display:flex;align-items:center;gap:12px;width:100%;max-width:420px}
.timeline-label{color:var(--muted);font-size:13px;font-weight:600;white-space:nowrap}
.timeline-track{flex:1;display:flex;align-items:center;gap:8px;min-width:0}
.tl-dot{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:2px solid var(--negar-saffron);color:var(--saffron-text);font-weight:800;font-size:13px;flex:none;background:transparent;transition:transform var(--negar-motion-fast) ease,background var(--negar-motion-fast) ease}
.tl-dot:hover{transform:scale(1.06)}
.tl-dot.on{background:var(--negar-saffron);color:var(--negar-night)}
.tl-line{height:2px;flex:1;background:rgba(245,165,36,0.45)}

.site-footer{max-width:1160px;margin:24px auto 40px;padding:20px 24px 0;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:16px;justify-content:space-between;color:var(--muted);font-size:13px}
.site-footer a:hover{color:var(--negar-violet)}

/* Docs layout (05-docs) */
.docs-shell{display:grid;grid-template-columns:250px minmax(0,1fr);gap:36px;max-width:1360px;margin:0 auto;padding:28px 32px 64px;align-items:start}
.sidebar{position:sticky;top:88px;display:flex;flex-direction:column;gap:4px}
.side-link{display:block;width:100%;text-align:start;padding:7px 12px;border-radius:8px;font-size:14px;color:var(--fg);transition:background var(--negar-motion-fast) ease}
.side-link:hover{background:rgba(109,74,255,0.08)}
.side-link.is-active{background:rgba(109,74,255,0.14);color:var(--negar-violet);font-weight:700}
.doc-main{max-width:920px;width:100%;min-width:0}
.doc-section{display:none}
.doc-section.is-active{display:block}
.doc-section h1,.doc-section h2{font-size:32px;font-weight:800;line-height:1.4;margin-bottom:4px}
.doc-kicker{color:var(--muted);font-size:14px;margin-bottom:18px}
.doc-section h3{font-size:19px;font-weight:700;margin:24px 0 8px}
.doc-section p,.doc-section li{margin-bottom:12px}
.doc-section ul,.doc-section ol{padding-inline-start:22px;margin-bottom:14px}
.code-block{background:var(--editor-bg);color:var(--editor-fg);border-radius:var(--negar-radius-card);padding:16px 18px;font-family:"JetBrains Mono","Vazirmatn",monospace;font-size:13px;line-height:1.7;overflow-x:auto;direction:ltr;text-align:left;margin:14px 0;border:1px solid var(--negar-line-dark)}
.callout{background:var(--surface);border:1px solid var(--border);border-inline-start:5px solid var(--negar-saffron);border-radius:var(--negar-radius-card);padding:14px 18px;margin:20px 0}
.callout strong{color:var(--fg)}
.split-doc{border-radius:var(--negar-radius-card);overflow:hidden;border:1px solid var(--border);background:var(--surface);margin:18px 0;display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1.02fr)}
.split-doc .editor-pane{padding:14px 6px;font-size:11.5px}
.split-doc .preview-pane{padding:18px;gap:14px}
.doc-nav{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:28px;padding-top:18px;border-top:1px solid var(--border);flex-wrap:wrap}
.search-trigger{display:flex;align-items:center;justify-content:space-between;gap:16px;min-width:240px;max-width:340px;width:100%;padding:6px 14px;border-radius:12px;border:1px solid var(--border);background:var(--surface);color:var(--muted);font-size:13.5px}
.search-kbd{font-family:"Sora",monospace;font-size:12px;direction:ltr;padding:1px 6px;border-radius:6px;border:1px solid var(--border)}
.search-modal{position:fixed;inset:0;background:rgba(15,14,26,0.55);display:none;align-items:flex-start;justify-content:center;padding:80px 16px 24px;z-index:80}
.search-modal.is-open{display:flex}
.search-panel{width:100%;max-width:560px;background:var(--surface);border:1px solid var(--border);border-radius:var(--negar-radius-card);box-shadow:var(--shadow);overflow:hidden}
.search-input{width:100%;padding:14px 18px;border:0;border-bottom:1px solid var(--border);background:transparent;color:var(--fg);font:inherit;font-size:15px}
.search-results{max-height:340px;overflow-y:auto;padding:8px}
.search-hit{display:block;width:100%;text-align:start;padding:10px 12px;border-radius:10px}
.search-hit:hover,.search-hit:focus{background:rgba(109,74,255,0.12)}
.search-hit small{display:block;color:var(--muted);font-size:12.5px}
.mobile-menu-btn{display:none}
.doc-table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13.5px}
.doc-table th,.doc-table td{padding:9px 12px;border:1px solid var(--border);text-align:start}
.doc-table th{background:rgba(109,74,255,0.08);font-weight:700}
.en-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--negar-radius-card);padding:16px 18px;margin-top:16px;direction:ltr;text-align:left}

@media (max-width: 960px){
  .demo-frame,.split-doc{grid-template-columns:1fr}
  .docs-shell{grid-template-columns:1fr;padding:20px 16px 48px;gap:16px}
  .sidebar{display:none;position:static;background:var(--surface);border:1px solid var(--border);border-radius:var(--negar-radius-card);padding:10px}
  .sidebar.is-open{display:flex}
  .mobile-menu-btn{display:inline-flex}
  .nav-links{gap:10px}
  .nav-hide-sm{display:none}
  .search-trigger{min-width:0;max-width:160px;padding:6px 10px}
  .topbar{padding:0 12px;gap:8px}
  .btn{padding:7px 12px;font-size:13.5px}
  .demo-wrap{padding:0 14px}
}
@media (max-width: 480px){
  .search-kbd,.nav-hide-xs{display:none}
  .brand{font-size:18px}
  .hero{padding:32px 16px 0}
}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{transition:none!important;animation:none!important}
}
`;
}

function buildEditorRows(isCompact) {
  const rows = isCompact
    ? [
        { num: 1, text: "## مرتب‌سازی ادغامی", cls: "tok-head", dir: "rtl", step: 0 },
        { num: 2, text: "", cls: "", dir: "rtl", step: 0 },
        {
          num: 3,
          text: "- آرایه را نصف می‌کنیم {anim=fade click}",
          cls: "",
          dir: "rtl",
          step: 1,
          badge: "۱",
        },
        {
          num: 4,
          text: "- هر نیمه را بازگشتی مرتب می‌کنیم {anim=fade click}",
          cls: "",
          dir: "rtl",
          step: 2,
          badge: "۲",
        },
        {
          num: 5,
          text: "- دو نیمه‌ی مرتب را ادغام می‌کنیم {anim=fade click}",
          cls: "",
          dir: "rtl",
          step: 3,
          badge: "۳",
        },
      ]
    : [
        { num: 1, text: "---", cls: "tok-muted", dir: "ltr", step: 0 },
        { num: 2, text: "theme: negar-light", cls: "tok-key", dir: "ltr", step: 0 },
        { num: 3, text: "---", cls: "tok-muted", dir: "ltr", step: 0 },
        { num: 4, text: "## مرتب‌سازی ادغامی", cls: "tok-head", dir: "rtl", step: 0 },
        { num: 5, text: "", cls: "", dir: "rtl", step: 0 },
        {
          num: 6,
          text: "- آرایه را نصف می‌کنیم {anim=fade click}",
          cls: "",
          dir: "rtl",
          step: 1,
          badge: "۱",
        },
        {
          num: 7,
          text: "- هر نیمه را بازگشتی مرتب می‌کنیم {anim=fade click}",
          cls: "",
          dir: "rtl",
          step: 2,
          badge: "۲",
        },
        {
          num: 8,
          text: "- دو نیمه‌ی مرتب را ادغام می‌کنیم {anim=fade click}",
          cls: "",
          dir: "rtl",
          step: 3,
          badge: "۳",
        },
        { num: 9, text: "", cls: "", dir: "rtl", step: 0 },
        { num: 10, text: "$T(n) = 2T(n/2) + n$", cls: "tok-math", dir: "ltr", step: 0 },
      ];

  return rows
    .map((r) => {
      const btn = r.badge
        ? `<button type="button" class="click-badge${r.step <= 2 ? " on" : ""}" data-set-step="${r.step}" aria-label="پرش به کلیک ${r.step}">${r.badge}</button>`
        : "";
      const active = r.step === 2 ? " is-active" : "";
      const escaped = escapeHtml(r.text).replace(
        "{anim=fade click}",
        '<span dir="ltr" style="unicode-bidi:isolate;display:inline-block;color:#FBBF24">{anim=fade click}</span>',
      );
      return `<div class="code-row${active}" data-line-step="${r.step}"><span class="line-num">${r.num}</span><span class="line-text ${r.cls}" dir="${r.dir}">${escaped || "&nbsp;"}</span>${btn}</div>`;
    })
    .join("\n");
}

function buildLandingHtml() {
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>نگار — بنویس. کلیک به کلیک ارائه بده.</title>
  <link rel="icon" type="image/svg+xml" href="./assets/negar-logo.svg">
  <link rel="stylesheet" href="./styles.css">
</head>
<body data-theme="light">
  <a class="skip-link" href="#main">رفتن به محتوای اصلی</a>
  <header class="topbar">
    <a class="brand" href="./index.html"><img src="./assets/negar-logo.svg" alt="لوگوی نگار"><span>نگار</span></a>
    <span class="spacer"></span>
    <nav class="nav-links" aria-label="منوی اصلی">
      <a href="./docs.html">مستندات</a>
      <a class="nav-hide-xs" href="./docs.html#templates">قالب‌ها</a>
      <a class="en nav-hide-sm" href="${REPO_URL}">GitHub</a>
    </nav>
    <button type="button" class="icon-btn" id="dir-toggle" aria-label="تغییر جهت چیدمان">EN</button>
    <button type="button" class="icon-btn" id="theme-toggle" aria-label="تغییر پوسته روشن و تیره">تیره</button>
    <a class="btn btn-primary" href="${RELEASES_URL}">دریافت افزونه</a>
  </header>

  <main id="main">
    <section class="hero">
      <h1 data-i18n="heroTitle">بنویس. کلیک به کلیک <span class="accent">ارائه</span> بده.</h1>
      <p data-i18n="heroSub">متن Markdown فارسی، پاورپوینتِ قابل ویرایش با انیمیشن، فرمول و کد. متن‌باز و آفلاین.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="${RELEASES_URL}" data-i18n="ctaPrimary">دریافت از GitHub Releases</a>
        <a class="btn btn-secondary" href="./docs.html#first-deck" data-i18n="ctaSecondary">راهنمای ۱۵ دقیقه‌ای</a>
      </div>
    </section>

    <section class="demo-wrap" aria-label="نمونه‌ی زنده‌ی کامپایل نگار">
      <div class="demo-frame">
        <div class="editor-pane" aria-label="کد Markdown نمونه">
          ${buildEditorRows(false)}
        </div>
        <div class="preview-pane">
          <div class="slide-box">
            <iframe id="hero-slide" title="پیش‌نمایش واقعی اسلاید کامپایل‌شده با نگار" src="./demos/mergesort-light.html"></iframe>
          </div>
          <div class="timeline" role="group" aria-label="خط زمانی کلیک‌ها">
            <span class="timeline-label" data-i18n="clicks">کلیک‌ها</span>
            <div class="timeline-track">
              <button type="button" class="tl-dot on" data-set-step="1" aria-pressed="true" aria-label="کلیک ۱">۱</button>
              <span class="tl-line" aria-hidden="true"></span>
              <button type="button" class="tl-dot on" data-set-step="2" aria-pressed="true" aria-label="کلیک ۲">۲</button>
              <span class="tl-line" aria-hidden="true"></span>
              <button type="button" class="tl-dot" data-set-step="3" aria-pressed="false" aria-label="کلیک ۳">۳</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <span>نگار — کامپایلر ارائه‌ی فارسیِ Markdown (متن‌باز، آفلاین، یک <span class="en">Deck IR</span> واحد)</span>
    <span style="display:flex;gap:14px;flex-wrap:wrap">
      <a href="./docs.html">مستندات</a>
      <a href="${RELEASES_URL}">GitHub Releases</a>
      <a href="./fonts/LICENSES.txt">مجوز فونت‌ها (SIL OFL)</a>
      <a class="en" href="${REPO_URL}">Source</a>
    </span>
  </footer>

  <script src="./site.js"></script>
</body>
</html>
`;
}

const DOC_LESSONS = [
  {
    id: "install",
    title: "نصب",
    kicker: "قدم ۱ از ۴ · راه‌اندازی CLI و افزونه‌ی VS Code",
    body: `<p>نگار از طریق <strong>GitHub Releases</strong> (بسته‌ی <code class="mono">.vsix</code>) و اجرای محلی خط فرمان در دسترس است. افزونه فعلاً در Marketplace منتشر نشده است.</p>
<pre class="code-block">git clone ${REPO_URL}.git
cd Negar
pnpm install
pnpm build
node packages/cli/dist/cli.js --help</pre>
<p>برای نصب افزونه‌ی VS Code، فایل <code class="mono">negar-*.vsix</code> را از صفحه‌ی Releases دریافت کرده و در VS Code با گزینه‌ی <em>Install from VSIX…</em> نصب کنید.</p>`,
  },
  {
    id: "first-deck",
    title: "اولین ارائه در ۱۵ دقیقه",
    kicker: "قدم ۲ از ۴ · نمایش تدریجی نکته‌ها",
    body: `<p>کنار هر خط <code class="mono" dir="ltr">{anim=fade click}</code> بنویس تا با کلیک ظاهر شود. ستون اول کد واقعی Markdown است و اسلاید کناری، خروجی کامپایل‌شده‌ی واقعی نگار را نشان می‌دهد.</p>
<div class="split-doc">
  <div class="editor-pane" aria-label="کد نمونه راهنمای ۱۵ دقیقه‌ای">
    ${buildEditorRows(true)}
  </div>
  <div class="preview-pane">
    <div class="slide-box">
      <iframe id="docs-slide" title="خروجی واقعی اسلاید مرتب‌سازی ادغامی" src="./demos/mergesort-light.html"></iframe>
    </div>
    <div class="timeline" role="group" aria-label="خط زمانی کلیک‌های مثال">
      <span class="timeline-label">کلیک‌ها</span>
      <div class="timeline-track">
        <button type="button" class="tl-dot on" data-set-step="1" aria-pressed="true" aria-label="کلیک ۱">۱</button>
        <span class="tl-line" aria-hidden="true"></span>
        <button type="button" class="tl-dot" data-set-step="2" aria-pressed="false" aria-label="کلیک ۲">۲</button>
        <span class="tl-line" aria-hidden="true"></span>
        <button type="button" class="tl-dot" data-set-step="3" aria-pressed="false" aria-label="کلیک ۳">۳</button>
      </div>
    </div>
  </div>
</div>
<div class="callout"><strong>اگر کلیک کار نکرد:</strong> آکولاد <code class="mono" dir="ltr">{anim=fade click}</code> باید انتهای همان خط بماند و با فاصله از متن جدا شود.</div>
<h3>ساخت خروجی‌های PPTX، HTML و PDF</h3>
<pre class="code-block">negar build slides.md --to pptx,html,pdf
negar doctor slides.md</pre>`,
  },
  {
    id: "layouts",
    title: "اسلاید و چیدمان",
    kicker: "جداسازی اسلاید با --- و چیدمان‌های بومی RTL/LTR",
    body: `<p>چیدمان‌های پشتیبانی‌شده شامل <code class="mono">title</code>، <code class="mono">content</code>، <code class="mono">two-column</code>، <code class="mono">comparison</code>، <code class="mono">quote</code>، <code class="mono">timeline</code>، <code class="mono">toc</code>، <code class="mono">full-bleed</code> و <code class="mono">quiz</code> هستند. در حالت RTL ترتیب ستون‌ها و جهت timeline به‌صورت خودکار آینه می‌شود.</p>
<pre class="code-block">## مقایسه روش‌ها {layout=comparison}

::: comparison 50/50
### روش اول
- نکته الف
+++
### روش دوم
- نکته ب
:::</pre>`,
  },
  {
    id: "animations",
    title: "انیمیشن و کلیک",
    kicker: "افکت‌های بومی پاورپوینت و جدول زمان‌بندی یکسان در HTML",
    body: `<p>افکت‌های <code class="mono">appear</code>، <code class="mono">fade</code>، <code class="mono">fly</code>، <code class="mono">wipe</code> و <code class="mono">zoom</code> با تریگرهای <code class="mono">click</code>، <code class="mono">with</code> و <code class="mono">after</code> پشتیبانی می‌شوند. برای پنهان/نمایش محتوای اسلاید در جزوه از <code class="mono">::: only slide</code> و <code class="mono">::: only handout</code> استفاده کنید.</p>`,
  },
  {
    id: "bidi",
    title: "فارسی و انگلیسی کنار هم",
    kicker: "تقسیم دقیق BiDi، ارقام فارسی و اصلاح ی/ک عربی",
    body: `<p>موتور <code class="mono">@negar/bidi</code> متن فارسی را از شناسه‌های انگلیسی، کد و فرمول جدا می‌کند. دستور <code class="mono">negar lint --fix</code> حروف عربی (<code class="mono">ي</code>، <code class="mono">ك</code>) را فقط در متن عادی اصلاح می‌کند و کد و فرمول را دست‌نخورده می‌گذارد.</p>`,
  },
  {
    id: "math-code",
    title: "فرمول و کد",
    kicker: "قدم ۳ از ۴ · OMML بومی، هایلایت Shiki و {src=...}",
    body: `<p>فرمول‌های LaTeX در PPTX به OMML بومی قابل ویرایش تبدیل می‌شوند. بلوک‌های کد از <code class="mono">steps</code>، <code class="mono">callout</code> فارسی و خواندن امن از فایل داخل ریشه‌ی ارائه (<code class="mono">{src="./app.ts" lines=10-25}</code>) پشتیبانی می‌کنند.</p>
<div class="slide-box" style="margin:16px 0"><iframe title="نمونه واقعی فرمول ریاضی کامپایل‌شده" src="./demos/math-light.html"></iframe></div>`,
  },
  {
    id: "data-diagrams",
    title: "نمودار و Mermaid",
    kicker: "فلوچارت، Sequence، نمودار CSV، QR و BibTeX",
    body: `<p>نگار فلوچارت و sequence diagram مربوط به Mermaid را بدون مرورگر به شکل‌ها و اتصال‌دهنده‌های چسبیده‌ی بومی PowerPoint تبدیل می‌کند. نمودارهای CSV با workbook داخلی <code class="mono">.xlsx</code> ساخته می‌شوند و <code class="mono">::: qr</code> آفلاین و برداری است.</p>
<div class="slide-box" style="margin:16px 0"><iframe title="نمونه واقعی نمودار Mermaid کامپایل‌شده" src="./demos/mermaid-light.html"></iframe></div>`,
  },
  {
    id: "stage3",
    title: "Morph، حافظه و الگوریتم",
    kicker: "انتقال Magic Move، پشته/هیپ و Merge Sort / BFS",
    body: `<p>با <code class="mono">transition: morph</code> و <code class="mono">{morph=id}</code> انتقال‌های نرم بین اسلایدها تولید می‌شود. بلوک‌های <code class="mono">::: memory</code>، <code class="mono">::: algorithm mergesort</code> و <code class="mono">::: algorithm bfs</code> بدون اجرای هیچ کدی از داخل اسلاید و به‌صورت قطعی ساخته می‌شوند.</p>`,
  },
  {
    id: "templates",
    title: "قالب‌های دانشگاهی",
    kicker: "ساخت سریع ارائه از ترمینال با قالب‌های آماده",
    body: `<p>قالب‌های آماده‌ی فعلی از طریق CLI و فرمان <code class="mono">Negar: New Deck from Template</code> در VS Code در دسترس هستند (گالری تصویری وب در فاز ۴ پیاده‌سازی می‌شود):</p>
<pre class="code-block">negar new --template lecture ./lecture.md
negar new --template thesis-defense ./defense.md
negar new --template paper-presentation ./paper.md
negar new --template lab-report ./lab.md</pre>`,
  },
  {
    id: "custom-themes",
    title: "تم سفارشی",
    kicker: "قالب داده‌محور YAML/JSON با اعتبارسنجی schema و کنتراست",
    body: `<p>فایل تم فقط داخل پوشه‌ی ریشه‌ی ارائه خوانده می‌شود و می‌تواند از <code class="mono">negar-light</code> یا <code class="mono">negar-dark</code> ارث‌بری کند. رنگ‌های کم‌کنتراست با <code class="mono">NEG-THEME-003</code> گزارش می‌شوند.</p>
<pre class="code-block">extends: negar-light
id: uni-theme
name: University Theme
colors:
  primary: "#0F766E"
  accent: "#B45309"</pre>`,
  },
  {
    id: "doctor",
    title: "بررسی سلامت ارائه",
    kicker: "دستور negar doctor برای کنترل سرریز، کنتراست و زمان",
    body: `<p>با <code class="mono">negar doctor slides.md</code> موارد زیر با <code class="mono">file:line</code> و راه رفع گزارش می‌شوند:</p>
<ul>
  <li>سرریز و شلوغی (<code class="mono">NEG-DOCTOR-001</code>)</li>
  <li>کنتراست WCAG AA (<code class="mono">NEG-DOCTOR-002</code>)</li>
  <li>متن جایگزین تصویر (<code class="mono">NEG-DOCTOR-003</code>)</li>
  <li>ترتیب خواندن RTL/LTR (<code class="mono">NEG-DOCTOR-004</code>)</li>
  <li>تخمین زمان ارائه و اسلایدهای بالای ۳ دقیقه (<code class="mono">NEG-DOCTOR-005</code>)</li>
</ul>`,
  },
  {
    id: "plugins",
    title: "افزونه‌ها و امنیت",
    kicker: "قرارداد خالص Deck IR با فعال‌سازی صریح کاربر (ADR-0004)",
    body: `<p>فایل‌های Markdown <strong>هرگز</strong> نمی‌توانند کد یا افزونه بارگذاری کنند؛ فیلد <code class="mono">plugins:</code> در frontmatter نادیده گرفته شده و هشدار <code class="mono">NEG-PLUGIN-001</code> صادر می‌شود.</p>
<pre class="code-block">negar build slides.md --plugin ./examples/plugins/badge-plugin.mjs</pre>
<p>افزونه‌های محلی که صریحاً با <code class="mono">--plugin</code> فعال می‌شوند با دسترسی‌های کاربر اجرا می‌شوند.</p>`,
  },
  {
    id: "cli",
    title: "خط فرمان",
    kicker: "مرجع دستورات اصلی CLI نگار",
    body: `<table class="doc-table">
  <thead><tr><th>دستور</th><th>کاربرد</th></tr></thead>
  <tbody>
    <tr><td class="mono">negar build deck.md</td><td>ساخت خروجی PPTX، HTML و PDF</td></tr>
    <tr><td class="mono">negar watch deck.md</td><td>بازسازی خودکار هنگام ذخیره</td></tr>
    <tr><td class="mono">negar lint deck.md --fix</td><td>اصلاح ی/ک عربی و بررسی نیم‌فاصله</td></tr>
    <tr><td class="mono">negar doctor deck.md --json</td><td>بررسی سلامت، کنتراست و تخمین زمان</td></tr>
    <tr><td class="mono">negar verify deck.pptx</td><td>بررسی باز شدن در PowerPoint و خروجی PNG</td></tr>
    <tr><td class="mono">negar new --template &lt;id&gt;</td><td>ساخت ارائه‌ی جدید از قالب دانشگاهی</td></tr>
  </tbody>
</table>`,
  },
  {
    id: "troubleshooting",
    title: "خطاها و راه‌حل",
    kicker: "قدم ۴ از ۴ · رفع مشکلات رایج",
    body: `<div class="callout"><strong>اگر مسیر فایل فاصله یا فارسی دارد:</strong> مسیر را داخل کوتیشن بگذارید: <code class="mono">negar build "ارائه اول/slides.md"</code>.</div>
<div class="callout"><strong>اگر <code class="mono">NEG-ASSET-001</code> دیدید:</strong> تصویر باید فایل محلی داخل پوشه‌ی ارائه باشد؛ لینک‌های اینترنتی یا <code class="mono">../</code> مسدود می‌شوند.</div>
<div class="callout"><strong>اگر <code class="mono">NEG-PLUGIN-001</code> دیدید:</strong> افزونه از داخل فایل Markdown بارگذاری نمی‌شود؛ از پرچم <code class="mono">--plugin</code> استفاده کنید.</div>`,
  },
  {
    id: "roadmap",
    title: "نقشه‌ی راه فاز ۴",
    kicker: "صفحه‌های طراحی‌شده اما هنوز پیاده‌سازی‌نشده",
    body: `<p>طبق <code class="mono">docs/design/UI_SPEC.md</code>، چهار صفحه‌ی زیر در این فاز فقط مستند شده‌اند و برای فاز ۴ برنامه‌ریزی شده‌اند:</p>
<ul>
  <li><strong>ویرایشگر وب (<code class="mono">02-editor</code>)</strong> — پیاده‌سازی در فاز ۴</li>
  <li><strong>نمای ارائه‌دهنده (<code class="mono">03-presenter</code>)</strong> — پیاده‌سازی در فاز ۴</li>
  <li><strong>گالری تصویری قالب‌ها (<code class="mono">04-templates</code>)</strong> — پیاده‌سازی در فاز ۴</li>
  <li><strong>موبایل و ریموت (<code class="mono">06-mobile</code>)</strong> — پیاده‌سازی در فاز ۴ (نیازمند ADR امنیتی جداگانه پیش از هر کد شبکه‌ای)</li>
</ul>`,
  },
];

function buildDocsHtml() {
  const sidebarItems = DOC_LESSONS.map(
    (l) =>
      `<button type="button" class="side-link${l.id === "first-deck" ? " is-active" : ""}" data-lesson="${l.id}">${escapeHtml(l.title)}</button>`,
  ).join("\n");

  const sections = DOC_LESSONS.map((l, idx) => {
    const prev = DOC_LESSONS[idx - 1];
    const next = DOC_LESSONS[idx + 1];
    const prevBtn = prev
      ? `<button type="button" class="btn btn-secondary" data-lesson="${prev.id}">→ ${escapeHtml(prev.title)}</button>`
      : `<span></span>`;
    const nextBtn = next
      ? `<button type="button" class="btn btn-primary" data-lesson="${next.id}">قدم بعد: ${escapeHtml(next.title)} ←</button>`
      : `<span></span>`;
    return `<article class="doc-section${l.id === "first-deck" ? " is-active" : ""}" id="lesson-${l.id}" data-section="${l.id}">
  <h1>${escapeHtml(l.title)}</h1>
  <p class="doc-kicker">${escapeHtml(l.kicker)}</p>
  ${l.body}
  <div class="doc-nav">${prevBtn}${nextBtn}</div>
</article>`;
  }).join("\n");

  const searchIndex = JSON.stringify(
    DOC_LESSONS.map((l) => ({
      id: l.id,
      title: l.title,
      kicker: l.kicker,
      text: l.body
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    })),
  );

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>مستندات نگار — اولین ارائه در ۱۵ دقیقه</title>
  <link rel="icon" type="image/svg+xml" href="./assets/negar-logo.svg">
  <link rel="stylesheet" href="./styles.css">
</head>
<body data-theme="light">
  <a class="skip-link" href="#doc-main">رفتن به متن مستندات</a>
  <header class="topbar">
    <button type="button" class="icon-btn mobile-menu-btn" id="menu-toggle" aria-label="باز کردن فهرست درس‌ها">فهرست</button>
    <a class="brand" href="./index.html"><img src="./assets/negar-logo.svg" alt="لوگوی نگار"><span>نگار</span></a>
    <span class="nav-hide-xs" style="color:var(--muted);font-weight:600">مستندات</span>
    <span class="spacer"></span>
    <button type="button" class="search-trigger" id="open-search" aria-label="جست‌وجوی آفلاین مستندات">
      <span>جست‌وجو…</span>
      <span class="search-kbd">Ctrl K</span>
    </button>
    <button type="button" class="icon-btn" id="dir-toggle" aria-label="تغییر زبان و جهت">EN</button>
    <button type="button" class="icon-btn" id="theme-toggle" aria-label="تغییر پوسته روشن و تیره">تیره</button>
  </header>

  <div class="docs-shell">
    <nav class="sidebar" id="docs-sidebar" aria-label="فهرست مستندات">
      ${sidebarItems}
    </nav>
    <main class="doc-main" id="doc-main">
      ${sections}
      <section class="en-card" id="en-quickstart" hidden>
        <h2 style="font-size:22px;margin-bottom:8px">Negar Quick Overview (English)</h2>
        <p>Negar compiles Persian-first Markdown decks into editable PowerPoint (<code>.pptx</code>), single-file offline HTML, and vector PDF from one shared <code>Deck IR</code>.</p>
        <pre class="code-block">negar build slides.md --to pptx,html,pdf
negar doctor slides.md
negar new --template lecture ./lecture.md</pre>
        <p style="font-size:13.5px;color:var(--muted);margin:0">Download builds from <a style="color:var(--negar-violet);text-decoration:underline" href="${RELEASES_URL}">GitHub Releases</a>. Zero external network requests; local SIL OFL fonts bundled.</p>
      </section>
    </main>
  </div>

  <div class="search-modal" id="search-modal" role="dialog" aria-modal="true" aria-label="جست‌وجوی آفلاین مستندات">
    <div class="search-panel">
      <input class="search-input" id="search-input" type="search" placeholder="جست‌وجو در مستندات… (Esc برای بستن)">
      <div class="search-results" id="search-results"></div>
    </div>
  </div>

  <script>window.__NEGAR_DOCS_INDEX = ${searchIndex};</script>
  <script src="./site.js"></script>
</body>
</html>
`;
}

function buildSiteJs() {
  return `(() => {
  const digitsFa = ["۰", "۱", "۲", "۳"];
  const body = document.body;
  const html = document.documentElement;
  let currentStep = 2;

  function applyStep(step) {
    currentStep = Math.max(1, Math.min(3, step));
    document.querySelectorAll("[data-set-step]").forEach((btn) => {
      const s = Number(btn.getAttribute("data-set-step"));
      const on = s <= currentStep;
      btn.classList.toggle("on", on);
      if (btn.classList.contains("tl-dot")) {
        btn.setAttribute("aria-pressed", String(on));
      }
    });
    document.querySelectorAll("[data-line-step]").forEach((row) => {
      const s = Number(row.getAttribute("data-line-step"));
      row.classList.toggle("is-active", s === currentStep);
    });
    ["hero-slide", "docs-slide"].forEach((id) => {
      const frame = document.getElementById(id);
      if (frame && frame.contentWindow) {
        try {
          frame.contentWindow.postMessage({ type: "setStep", index: 0, step: currentStep }, "*");
        } catch (_) {}
      }
    });
  }

  document.addEventListener("click", (e) => {
    const stepBtn = e.target.closest("[data-set-step]");
    if (stepBtn) {
      applyStep(Number(stepBtn.getAttribute("data-set-step")));
      return;
    }
    const lessonBtn = e.target.closest("[data-lesson]");
    if (lessonBtn) {
      activateLesson(lessonBtn.getAttribute("data-lesson"));
      document.getElementById("docs-sidebar")?.classList.remove("is-open");
      return;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.closest(".timeline")) {
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        applyStep(html.dir === "rtl" ? currentStep + 1 : currentStep - 1);
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        applyStep(html.dir === "rtl" ? currentStep - 1 : currentStep + 1);
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      const modal = document.getElementById("search-modal");
      if (modal) {
        e.preventDefault();
        modal.classList.add("is-open");
        renderSearch("");
        document.getElementById("search-input")?.focus();
      }
    }
    if (e.key === "Escape") {
      document.getElementById("search-modal")?.classList.remove("is-open");
    }
  });

  const themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const dark = body.getAttribute("data-theme") !== "dark";
      body.setAttribute("data-theme", dark ? "dark" : "light");
      themeBtn.textContent = dark ? "روشن" : "تیره";
      const demoSrc = dark ? "./demos/mergesort-dark.html" : "./demos/mergesort-light.html";
      ["hero-slide", "docs-slide"].forEach((id) => {
        const frame = document.getElementById(id);
        if (frame) {
          frame.setAttribute("src", demoSrc);
          frame.addEventListener("load", () => applyStep(currentStep), { once: true });
        }
      });
    });
  }

  const dirBtn = document.getElementById("dir-toggle");
  if (dirBtn) {
    dirBtn.addEventListener("click", () => {
      const nextLtr = html.dir !== "ltr";
      html.dir = nextLtr ? "ltr" : "rtl";
      html.lang = nextLtr ? "en" : "fa";
      dirBtn.textContent = nextLtr ? "FA" : "EN";
      const enCard = document.getElementById("en-quickstart");
      if (enCard) enCard.hidden = !nextLtr;
      const heroTitle = document.querySelector("[data-i18n='heroTitle']");
      const heroSub = document.querySelector("[data-i18n='heroSub']");
      const ctaP = document.querySelector("[data-i18n='ctaPrimary']");
      const ctaS = document.querySelector("[data-i18n='ctaSecondary']");
      const cl = document.querySelector("[data-i18n='clicks']");
      if (heroTitle) {
        heroTitle.innerHTML = nextLtr
          ? 'Write. Present <span class="accent">click by click</span>.'
          : 'بنویس. کلیک به کلیک <span class="accent">ارائه</span> بده.';
      }
      if (heroSub) {
        heroSub.textContent = nextLtr
          ? "Persian-first Markdown compiled to editable PPTX, offline HTML, and vector PDF."
          : "متن Markdown فارسی، پاورپوینتِ قابل ویرایش با انیمیشن، فرمول و کد. متن‌باز و آفلاین.";
      }
      if (ctaP) ctaP.textContent = nextLtr ? "Download on GitHub Releases" : "دریافت از GitHub Releases";
      if (ctaS) ctaS.textContent = nextLtr ? "15-minute guide" : "راهنمای ۱۵ دقیقه‌ای";
      if (cl) cl.textContent = nextLtr ? "Clicks" : "کلیک‌ها";
      document.querySelectorAll(".tl-dot").forEach((b) => {
        const s = Number(b.getAttribute("data-set-step"));
        b.textContent = nextLtr ? String(s) : digitsFa[s];
      });
    });
  }

  document.getElementById("menu-toggle")?.addEventListener("click", () => {
    document.getElementById("docs-sidebar")?.classList.toggle("is-open");
  });

  function activateLesson(id) {
    if (!id) return;
    const sections = document.querySelectorAll(".doc-section");
    if (sections.length === 0) return;
    const target = document.getElementById("lesson-" + id);
    if (!target) return;
    sections.forEach((s) => s.classList.toggle("is-active", s === target));
    document.querySelectorAll(".side-link").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-lesson") === id);
    });
    history.replaceState(null, "", "#" + id);
  }

  const index = Array.isArray(window.__NEGAR_DOCS_INDEX) ? window.__NEGAR_DOCS_INDEX : [];
  function renderSearch(query) {
    const out = document.getElementById("search-results");
    if (!out) return;
    const q = query.trim().toLowerCase();
    const score = (item) => {
      if (!q) return 1;
      const id = item.id.toLowerCase();
      const title = item.title.toLowerCase();
      const kicker = item.kicker.toLowerCase();
      const text = item.text.toLowerCase();
      if (id === q || title.includes(q)) return 4;
      if (id.includes(q) || kicker.includes(q)) return 3;
      if (text.includes(q)) return 1;
      return 0;
    };
    const hits = q
      ? index
          .map((item) => ({ item, s: score(item) }))
          .filter((entry) => entry.s > 0)
          .sort((a, b) => b.s - a.s)
          .map((entry) => entry.item)
      : index;
    out.innerHTML = "";
    if (hits.length === 0) {
      const empty = document.createElement("div");
      empty.style.padding = "12px";
      empty.textContent = "نتیجه‌ای پیدا نشد.";
      out.appendChild(empty);
      return;
    }
    hits.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "search-hit";
      const strong = document.createElement("strong");
      strong.textContent = item.title;
      const small = document.createElement("small");
      small.textContent = item.kicker;
      btn.appendChild(strong);
      btn.appendChild(small);
      btn.addEventListener("click", () => {
        document.getElementById("search-modal")?.classList.remove("is-open");
        activateLesson(item.id);
      });
      out.appendChild(btn);
    });
  }

  document.getElementById("open-search")?.addEventListener("click", () => {
    document.getElementById("search-modal")?.classList.add("is-open");
    renderSearch("");
    document.getElementById("search-input")?.focus();
  });
  document.getElementById("search-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "search-modal") e.currentTarget.classList.remove("is-open");
  });
  document.getElementById("search-input")?.addEventListener("input", (e) => {
    renderSearch(e.target.value);
  });

  if (location.hash.length > 1) {
    activateLesson(location.hash.slice(1));
  }
  window.addEventListener("load", () => applyStep(currentStep));
})();
`;
}

async function verifyAllExamples() {
  const examplesDir = join(REPO_ROOT, "examples");
  const mdFiles = readdirSync(examplesDir)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .sort();
  const tmpOut = mkdtempSync(join(tmpdir(), "negar-ci-examples-"));
  try {
    let built = 0;
    for (const file of mdFiles) {
      const full = join(examplesDir, file);
      const res = await buildDeck(full, {
        outDir: join(tmpOut, file.replace(/\.md$/, "")),
        formats: ["pptx", "html"],
        noHighlight: true,
      });
      if (res.hasErrors) {
        const msg = res.diagnostics.map((d) => `${d.code}: ${d.message}`).join("; ");
        throw new Error(`Example deck failed to build (${file}): ${msg}`);
      }
      built += 1;
    }
    console.log(`Verified ${built} example deck(s) in examples/*.md with 0 errors.`);
  } finally {
    rmSync(tmpOut, { recursive: true, force: true });
  }
}

async function main() {
  if (existsSync(OUT_DIR)) {
    rmSync(OUT_DIR, { recursive: true, force: true });
  }
  copyAssets();
  compileDemoHtml(HERO_MARKDOWN, "negar-light", 2, join(OUT_DIR, "demos", "mergesort-light.html"));
  compileDemoHtml(HERO_MARKDOWN, "negar-dark", 2, join(OUT_DIR, "demos", "mergesort-dark.html"));
  compileDemoHtml(MATH_MARKDOWN, "negar-light", 1, join(OUT_DIR, "demos", "math-light.html"));
  compileDemoHtml(MERMAID_MARKDOWN, "negar-light", 0, join(OUT_DIR, "demos", "mermaid-light.html"));
  writeFileSync(join(OUT_DIR, "styles.css"), buildSharedCss(), "utf8");
  writeFileSync(join(OUT_DIR, "site.js"), buildSiteJs(), "utf8");
  writeFileSync(join(OUT_DIR, "index.html"), buildLandingHtml(), "utf8");
  writeFileSync(join(OUT_DIR, "docs.html"), buildDocsHtml(), "utf8");
  console.log(`Built static offline site at ${OUT_DIR}`);

  if (process.argv.includes("--verify-examples")) {
    await verifyAllExamples();
  }
}

await main();
