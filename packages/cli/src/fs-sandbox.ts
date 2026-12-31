import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import {
  createDiagnostic,
  type Diagnostic,
  type ImageElement,
  type IncludeResolver,
  isThemeFilePath,
  type ParsedSlide,
  parseCustomTheme,
  type ResolvedAsset,
  type SlideElement,
  type ThemeTokens,
  validateRelativePath,
} from "@negar/core";

const IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

/**
 * Verify `realTarget` stays strictly within `realRoot` after symlink resolution.
 * Handles POSIX and Windows paths (including Unicode/Persian directory names and spaces).
 */
export function isPathInsideRoot(realTarget: string, realRoot: string): boolean {
  const rel = relative(realRoot, realTarget);
  if (rel === "") {
    return true;
  }
  return !rel.startsWith("..") && !isAbsolute(rel);
}

function toCanonicalPosix(realTarget: string, realRoot: string): string {
  return relative(realRoot, realTarget).replaceAll("\\", "/");
}

/**
 * Build a sandboxed Node.js `IncludeResolver` bound to `rootDir`.
 * Rejects path traversal, escaping symlinks/junctions, and non-file targets.
 */
export function createOsIncludeResolver(rootDir: string): IncludeResolver {
  const realRoot = realpathSync(resolve(rootDir));

  return {
    resolveCanonical(specifier: string, fromFile: string): string | null {
      const checked = validateRelativePath(specifier, fromFile);
      if (!checked.ok) {
        return null;
      }
      const candidate = resolve(realRoot, ...checked.normalized.split("/"));
      if (!existsSync(candidate)) {
        // Return normalized relative path so parser reports NEG-INCLUDE-005 (missing file)
        // instead of misreporting it as a symlink escape (NEG-INCLUDE-002).
        return checked.normalized;
      }
      let realTarget: string;
      try {
        realTarget = realpathSync(candidate);
      } catch {
        return null;
      }
      if (!isPathInsideRoot(realTarget, realRoot)) {
        return null;
      }
      return toCanonicalPosix(realTarget, realRoot);
    },

    readText(canonicalPath: string): string | null {
      const candidate = join(realRoot, ...canonicalPath.split("/"));
      if (!existsSync(candidate)) {
        return null;
      }
      let realTarget: string;
      try {
        realTarget = realpathSync(candidate);
        if (!isPathInsideRoot(realTarget, realRoot)) {
          return null;
        }
        if (!statSync(realTarget).isFile()) {
          return null;
        }
        return readFileSync(realTarget, "utf8");
      } catch {
        return null;
      }
    },
  };
}

function readPngDimensions(bytes: Uint8Array): { widthPx: number; heightPx: number } | undefined {
  // PNG signature (8 bytes) + IHDR length (4) + "IHDR" (4) + width (4 BE) + height (4 BE).
  if (bytes.length < 24) {
    return undefined;
  }
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[12] === 0x49 &&
    bytes[13] === 0x48 &&
    bytes[14] === 0x44 &&
    bytes[15] === 0x52;
  if (!isPng) {
    return undefined;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const widthPx = view.getUint32(16, false);
  const heightPx = view.getUint32(20, false);
  if (widthPx === 0 || heightPx === 0) {
    return undefined;
  }
  return { widthPx, heightPx };
}

function collectImageElements(elements: readonly SlideElement[], out: ImageElement[]): void {
  for (const el of elements) {
    if (el.kind === "image") {
      out.push(el);
    }
  }
}

function readJpegDimensions(bytes: Uint8Array): { widthPx: number; heightPx: number } | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return undefined;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === undefined || marker === 0xd9 || marker === 0xda) {
      break;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      offset += 2;
      continue;
    }
    const segLen = view.getUint16(offset + 2, false);
    if (segLen < 2 || offset + 2 + segLen > bytes.length) {
      break;
    }
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 7) {
      const heightPx = view.getUint16(offset + 5, false);
      const widthPx = view.getUint16(offset + 7, false);
      if (widthPx > 0 && heightPx > 0) {
        return { widthPx, heightPx };
      }
      return undefined;
    }
    offset += 2 + segLen;
  }
  return undefined;
}

function readImageDimensions(
  bytes: Uint8Array,
  mimeType: string,
): { widthPx: number; heightPx: number } | undefined {
  if (mimeType === "image/png") return readPngDimensions(bytes);
  if (mimeType === "image/jpeg") return readJpegDimensions(bytes);
  if (mimeType === "image/svg+xml") return readSvgDimensions(bytes);
  return undefined;
}
function readSvgDimensions(bytes: Uint8Array): { widthPx: number; heightPx: number } | undefined {
  const text = Buffer.from(bytes.subarray(0, 4096)).toString("utf8");
  const viewBoxMatch = /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(
    text,
  );
  if (viewBoxMatch) {
    const w = Number(viewBoxMatch[1]);
    const h = Number(viewBoxMatch[2]);
    if (w > 0 && h > 0) return { widthPx: w, heightPx: h };
  }
  const wMatch = /\bwidth\s*=\s*["']\s*([\d.]+)/i.exec(text);
  const hMatch = /\bheight\s*=\s*["']\s*([\d.]+)/i.exec(text);
  if (wMatch && hMatch) {
    const w = Number(wMatch[1]);
    const h = Number(hMatch[1]);
    if (w > 0 && h > 0) return { widthPx: w, heightPx: h };
  }
  return undefined;
}

/**
 * Safely resolve a deck frontmatter `logo` path inside `rootDir` (PNG/JPEG/GIF/WebP/SVG).
 * Blocks path traversal and escaping symlinks; emits `NEG-ASSET-001` warning on failure.
 */
export function collectLogoAsset(
  logoPath: string | undefined,
  rootDir: string,
  diagnostics: Diagnostic[],
  file = "<input>",
): ResolvedAsset | null {
  const trimmed = logoPath?.trim();
  if (!trimmed) return null;
  const loc = { file, line: 1, column: 1 };

  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "warning",
        `Blocked external or inline logo URL '${trimmed}'; use a local relative PNG or SVG file.`,
        loc,
        "Place the logo file inside the deck directory and reference it via a relative path like `./logo.png`.",
      ),
    );
    return null;
  }

  const realRoot = realpathSync(resolve(rootDir));
  const checked = validateRelativePath(trimmed, file);
  if (!checked.ok) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "warning",
        `Blocked unsafe logo path '${trimmed}': ${checked.reason}.`,
        loc,
        "Keep the logo inside the deck root directory and use a relative path without '..'.",
      ),
    );
    return null;
  }

  const candidate = resolve(realRoot, ...checked.normalized.split("/"));
  if (!existsSync(candidate)) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "warning",
        `Logo file '${trimmed}' was not found; slides will render without a logo.`,
        loc,
        "Verify the relative `logo:` path exists next to your Markdown file.",
      ),
    );
    return null;
  }

  let realTarget: string;
  try {
    realTarget = realpathSync(candidate);
  } catch {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "warning",
        `Could not resolve logo file '${trimmed}'.`,
        loc,
        "Verify file permissions and path.",
      ),
    );
    return null;
  }

  if (!isPathInsideRoot(realTarget, realRoot) || !statSync(realTarget).isFile()) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "warning",
        `Blocked logo '${trimmed}': resolved path escapes the deck root or is not a file.`,
        loc,
        "Keep logo files and symlink targets inside the deck root directory.",
      ),
    );
    return null;
  }

  const mimeType = IMAGE_MIME_BY_EXT[extname(realTarget).toLowerCase()];
  if (!mimeType) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ASSET-001",
        "warning",
        `Unsupported logo format for '${trimmed}' (${extname(realTarget) || "no extension"}).`,
        loc,
        "Use a PNG, JPEG, GIF, WebP, or SVG logo file.",
      ),
    );
    return null;
  }

  const buf = readFileSync(realTarget);
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  const dims = readImageDimensions(bytes, mimeType);
  return {
    id: "deck-logo",
    sourcePath: trimmed,
    mimeType,
    bytes,
    ...(dims ? { widthPx: dims.widthPx, heightPx: dims.heightPx } : {}),
  };
}

/**
 * Safely resolve local relative image files referenced by parsed slides.
 * Blocks path traversal and escaping symlinks; emits `NEG-ASSET-001` warnings on failure.
 */
export function collectLocalImageAssets(
  slides: readonly ParsedSlide[],
  rootDir: string,
  diagnostics: Diagnostic[],
): ResolvedAsset[] {
  const realRoot = realpathSync(resolve(rootDir));
  const images: Array<{ img: ImageElement; isFullBleed: boolean }> = [];
  for (const slide of slides) {
    const slideImgs: ImageElement[] = [];
    collectImageElements(slide.elements, slideImgs);
    for (const img of slideImgs) {
      images.push({ img, isFullBleed: slide.layout === "full-bleed" });
    }
  }

  const assetsByPath = new Map<string, ResolvedAsset>();
  let nextIdx = 1;

  for (const { img, isFullBleed } of images) {
    if (/^https?:\/\//i.test(img.src) || img.src.startsWith("data:")) {
      if (isFullBleed) {
        diagnostics.push(
          createDiagnostic(
            "NEG-ASSET-001",
            "warning",
            `Blocked external or inline full-bleed image '${img.src}'; only local relative files inside the deck root are allowed.`,
            img.location,
            "Save the background image inside the deck directory and reference it via a relative path like `./assets/hero.png`.",
          ),
        );
      }
      continue;
    }
    const existing = assetsByPath.get(img.src);
    if (existing) {
      img.resolvedAssetId = existing.id;
      continue;
    }

    const checked = validateRelativePath(img.src, img.location.file ?? "");
    if (!checked.ok) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-001",
          "warning",
          `Blocked unsafe image path '${img.src}': ${checked.reason}.`,
          img.location,
          "Keep images inside the deck root directory and use relative paths without '..'.",
        ),
      );
      continue;
    }

    const candidate = resolve(realRoot, ...checked.normalized.split("/"));
    if (!existsSync(candidate)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-001",
          "warning",
          `Image file '${img.src}' was not found; a placeholder will be rendered.`,
          img.location,
          "Verify the relative path exists next to your Markdown file.",
        ),
      );
      continue;
    }

    let realTarget: string;
    try {
      realTarget = realpathSync(candidate);
    } catch {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-001",
          "warning",
          `Could not resolve image file '${img.src}'.`,
          img.location,
          "Verify file permissions and path.",
        ),
      );
      continue;
    }

    if (!isPathInsideRoot(realTarget, realRoot) || !statSync(realTarget).isFile()) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-001",
          "warning",
          `Blocked image '${img.src}': resolved path escapes the deck root or is not a file.`,
          img.location,
          "Keep image files and symlink targets inside the deck root directory.",
        ),
      );
      continue;
    }

    const mimeType = IMAGE_MIME_BY_EXT[extname(realTarget).toLowerCase()];
    if (!mimeType) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ASSET-001",
          "warning",
          `Unsupported image format for '${img.src}' (${extname(realTarget) || "no extension"}).`,
          img.location,
          "Use PNG, JPEG, GIF, or WebP images.",
        ),
      );
      continue;
    }

    const buf = readFileSync(realTarget);
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const dims = readImageDimensions(bytes, mimeType);
    const id = `asset-${nextIdx}`;
    nextIdx += 1;

    const asset: ResolvedAsset = {
      id,
      sourcePath: img.src,
      mimeType,
      bytes,
      ...(dims ? { widthPx: dims.widthPx, heightPx: dims.heightPx } : {}),
    };
    assetsByPath.set(img.src, asset);
    img.resolvedAssetId = id;
  }

  return [...assetsByPath.values()];
}

const MAX_THEME_FILE_BYTES = 128 * 1024;

/**
 * Resolve a built-in theme ID or load a sandboxed, data-only YAML/JSON custom theme file
 * located strictly inside `rootDir`. Rejects traversal, escaping symlinks, unsupported
 * extensions, invalid schemas (`NEG-THEME-001`), and audits WCAG AA contrast (`NEG-THEME-003`).
 */
export function resolveDeckTheme(
  requestedTheme: string,
  builtInThemes: Readonly<Record<string, ThemeTokens>>,
  options: {
    readonly rootDir?: string;
    readonly entryFile?: string;
    readonly diagnostics: Diagnostic[];
  },
): ThemeTokens | null {
  const trimmed = requestedTheme.trim();
  if (Object.hasOwn(builtInThemes, trimmed)) {
    return builtInThemes[trimmed] ?? null;
  }

  const loc = { file: options.entryFile ?? "deck.md", line: 1, column: 1 };
  if (!isThemeFilePath(trimmed)) {
    const names = Object.keys(builtInThemes).join(", ");
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-002",
        "error",
        `Unknown theme '${trimmed}'.`,
        loc,
        `Available themes: ${names}, or a relative '.yaml'/'.json' theme file inside the deck root.`,
      ),
    );
    return null;
  }

  if (!options.rootDir) {
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        `Cannot resolve custom theme file '${trimmed}' without a deck root directory.`,
        loc,
        "Save the Markdown file to disk or use a built-in theme ('negar-light' / 'negar-dark').",
      ),
    );
    return null;
  }

  const checked = validateRelativePath(trimmed, options.entryFile ?? "deck.md");
  if (!checked.ok) {
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        `Blocked custom theme path '${trimmed}': ${checked.reason}.`,
        loc,
        "Keep custom theme files inside the deck root directory and reference them via relative paths.",
      ),
    );
    return null;
  }

  const ext = extname(checked.normalized).toLowerCase();
  if (ext !== ".yaml" && ext !== ".yml" && ext !== ".json") {
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        `Unsupported custom theme file extension '${ext || "(none)"}' for '${trimmed}'.`,
        loc,
        "Use a data-only '.yaml', '.yml', or '.json' custom theme file.",
      ),
    );
    return null;
  }

  let realRoot: string;
  let realTarget: string;
  try {
    realRoot = realpathSync(resolve(options.rootDir));
    const candidate = resolve(realRoot, ...checked.normalized.split("/"));
    if (!existsSync(candidate)) {
      options.diagnostics.push(
        createDiagnostic(
          "NEG-THEME-001",
          "error",
          `Custom theme file not found: '${trimmed}'.`,
          loc,
          "Check the relative path to your YAML/JSON theme file.",
        ),
      );
      return null;
    }
    realTarget = realpathSync(candidate);
  } catch {
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        `Failed to resolve custom theme file '${trimmed}'.`,
        loc,
        "Ensure the theme file exists and stays inside the deck root directory.",
      ),
    );
    return null;
  }

  if (!isPathInsideRoot(realTarget, realRoot)) {
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        `Blocked custom theme '${trimmed}': target resolves outside the deck root directory.`,
        loc,
        "Place the theme file (and any symlink target) inside the deck root directory.",
      ),
    );
    return null;
  }

  const st = statSync(realTarget);
  if (!st.isFile() || st.size > MAX_THEME_FILE_BYTES) {
    options.diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        `Custom theme '${trimmed}' must be a regular file smaller than ${MAX_THEME_FILE_BYTES} bytes.`,
        loc,
        "Reduce the theme file size to data-only tokens.",
      ),
    );
    return null;
  }

  const raw = readFileSync(realTarget, "utf8");
  const parsed = parseCustomTheme(raw, ext === ".json" ? "json" : "yaml", builtInThemes, {
    file: checked.normalized,
    line: 1,
    column: 1,
  });
  options.diagnostics.push(...parsed.diagnostics);
  return parsed.theme;
}
