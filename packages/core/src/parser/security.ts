export interface IncludeResolver {
  /**
   * Canonicalize a relative include path (including resolving symlinks in host OS)
   * relative to the deck root directory.
   *
   * Return a normalized POSIX relative path (e.g. "slides/intro.md") if safe,
   * or `null` if the path escapes the deck root (e.g. via symlink) or is invalid.
   */
  resolveCanonical(specifier: string, fromFile: string): string | null;
  /** Read UTF-8 file contents for a canonical path, or `null` if missing/unreadable. */
  readText(canonicalPath: string): string | null;
}

export type PathCheckResult =
  | { readonly ok: true; readonly normalized: string }
  | { readonly ok: false; readonly reason: string };

const SAFE_URL_SCHEME_RE = /^(?:https?|mailto):/i;
const ANY_URL_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/;

/**
 * Pure POSIX relative-path validator (no `node:` imports).
 * Rejects null bytes, URL schemes, absolute paths, drive letters, UNC paths,
 * and `..` traversal escaping the deck root.
 */
export function validateRelativePath(specifier: string, fromFile = ""): PathCheckResult {
  if (specifier.length === 0) {
    return { ok: false, reason: "path is empty" };
  }
  if (specifier.includes("\0")) {
    return { ok: false, reason: "path contains a null byte" };
  }
  if (specifier.startsWith("\\\\") || specifier.startsWith("//")) {
    return { ok: false, reason: "UNC or network paths are not allowed" };
  }
  if (WINDOWS_DRIVE_RE.test(specifier)) {
    return { ok: false, reason: "Windows drive-prefixed paths are not allowed" };
  }
  if (ANY_URL_SCHEME_RE.test(specifier)) {
    return { ok: false, reason: "URL schemes are not allowed in @include paths" };
  }
  if (specifier.startsWith("/") || specifier.startsWith("\\")) {
    return { ok: false, reason: "absolute paths are not allowed" };
  }

  const normalizedSpecifier = specifier.replaceAll("\\", "/");
  const normalizedFrom = fromFile.replaceAll("\\", "/");
  const fromSegments = normalizedFrom.split("/").filter((s) => s.length > 0);
  // Drop filename segment from `fromFile` to get its directory.
  if (fromSegments.length > 0) {
    fromSegments.pop();
  }

  const combined = [...fromSegments, ...normalizedSpecifier.split("/")];
  const resolved: string[] = [];

  for (const segment of combined) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      if (resolved.length === 0) {
        return { ok: false, reason: "path escapes deck root directory" };
      }
      resolved.pop();
      continue;
    }
    if (WINDOWS_DRIVE_RE.test(segment)) {
      return { ok: false, reason: "Windows drive-prefixed segments are not allowed" };
    }
    resolved.push(segment);
  }

  if (resolved.length === 0) {
    return { ok: false, reason: "path does not reference a file" };
  }

  return { ok: true, normalized: resolved.join("/") };
}

/**
 * Validate a canonical path returned by a host IncludeResolver.
 * Defense-in-depth against bugs in caller-provided resolvers.
 */
export function isSafeCanonicalPath(canonicalPath: string): boolean {
  const checked = validateRelativePath(canonicalPath, "");
  return checked.ok && !checked.normalized.split("/").includes("..");
}

/**
 * Sanitize hyperlink URLs. Permits http:, https:, mailto:, fragment (#...),
 * and relative paths without executable schemes (javascript:, vbscript:, data:).
 */
export function sanitizeHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (trimmed.length === 0) {
    return null;
  }
  // Strip ASCII control characters and whitespace before scheme inspection.
  let compact = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code > 0x20 && code !== 0x7f) {
      compact += trimmed[i];
    }
  }
  if (compact.startsWith("#") || compact.startsWith("./") || compact.startsWith("../")) {
    return trimmed;
  }
  if (ANY_URL_SCHEME_RE.test(compact)) {
    return SAFE_URL_SCHEME_RE.test(compact) ? trimmed : null;
  }
  if (compact.startsWith("//")) {
    return null;
  }
  return trimmed;
}
