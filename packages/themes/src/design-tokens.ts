/**
 * Canonical Negar UI design tokens shared across the docs site, landing page,
 * previews, and future Phase 4 surfaces. Kept in sync with `docs/design/tokens.json`
 * and `docs/design/UI_SPEC.md`. Zero external dependencies, browser-safe.
 */
export interface NegarUiTokens {
  readonly colors: {
    readonly ink: string;
    readonly violet: string;
    readonly teal: string;
    readonly saffron: string;
    readonly saffronTextLight: string;
    readonly saffronTextDark: string;
    readonly paper: string;
    readonly night: string;
    readonly panelDark: string;
    readonly lineDark: string;
    readonly lineLight: string;
    readonly surfaceLight: string;
    readonly mutedLight: string;
    readonly textDark: string;
    readonly mutedDark: string;
  };
  readonly fonts: {
    readonly persian: string;
    readonly latin: string;
    readonly code: string;
    readonly persianLineHeight: number;
  };
  readonly typeScalePx: readonly [number, number, number, number, number];
  readonly spacingPx: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  readonly radiiPx: {
    readonly button: number;
    readonly card: number;
    readonly frame: number;
  };
  readonly motionMs: {
    readonly fast: number;
    readonly normal: number;
  };
  readonly breakpointsPx: readonly [number, number, number, number];
}

export const NEGAR_UI_TOKENS: NegarUiTokens = {
  colors: {
    ink: "#1E1B4B",
    violet: "#6D4AFF",
    teal: "#14B8A6",
    saffron: "#F5A524",
    saffronTextLight: "#B45309",
    saffronTextDark: "#FBBF24",
    paper: "#FAF7F2",
    night: "#0F0E1A",
    panelDark: "#17162A",
    lineDark: "#2B2945",
    lineLight: "#E9E4DA",
    surfaceLight: "#FFFFFF",
    mutedLight: "#5B587A",
    textDark: "#ECEAF8",
    mutedDark: "#9B97B8",
  },
  fonts: {
    persian: "Vazirmatn",
    latin: "Sora",
    code: "JetBrains Mono",
    persianLineHeight: 1.8,
  },
  typeScalePx: [13, 15, 19, 32, 52],
  spacingPx: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64],
  radiiPx: {
    button: 10,
    card: 14,
    frame: 18,
  },
  motionMs: {
    fast: 150,
    normal: 250,
  },
  breakpointsPx: [375, 768, 1280, 1440],
};

/** Emit CSS custom properties for light and dark UI modes from `NEGAR_UI_TOKENS`. */
export function buildDesignTokensCss(): string {
  const c = NEGAR_UI_TOKENS.colors;
  const f = NEGAR_UI_TOKENS.fonts;
  const r = NEGAR_UI_TOKENS.radiiPx;
  const m = NEGAR_UI_TOKENS.motionMs;
  return `:root{
  --negar-ink:${c.ink};
  --negar-violet:${c.violet};
  --negar-teal:${c.teal};
  --negar-saffron:${c.saffron};
  --negar-saffron-text:${c.saffronTextLight};
  --negar-paper:${c.paper};
  --negar-night:${c.night};
  --negar-panel-dark:${c.panelDark};
  --negar-line-dark:${c.lineDark};
  --negar-line-light:${c.lineLight};
  --negar-bg:${c.paper};
  --negar-surface:${c.surfaceLight};
  --negar-fg:${c.ink};
  --negar-fg-muted:${c.mutedLight};
  --negar-line:${c.lineLight};
  --negar-font-fa:"${f.persian}",sans-serif;
  --negar-font-en:"${f.latin}",sans-serif;
  --negar-font-code:"${f.code}","Courier New",monospace;
  --negar-lh-fa:${f.persianLineHeight};
  --negar-radius-btn:${r.button}px;
  --negar-radius-card:${r.card}px;
  --negar-radius-frame:${r.frame}px;
  --negar-motion-fast:${m.fast}ms;
  --negar-motion-normal:${m.normal}ms;
}
[data-theme="dark"]{
  --negar-bg:${c.night};
  --negar-surface:${c.panelDark};
  --negar-fg:${c.textDark};
  --negar-fg-muted:${c.mutedDark};
  --negar-line:${c.lineDark};
  --negar-saffron-text:${c.saffronTextDark};
}
@media (prefers-reduced-motion:reduce){
  :root{--negar-motion-fast:0ms;--negar-motion-normal:0ms;}
}`;
}
