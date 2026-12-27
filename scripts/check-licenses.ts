import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ALLOWED_SPDX_LICENSES = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
  "MPL-2.0",
  "CC0-1.0",
  "Unlicense",
  "BlueOak-1.0.0",
  "Python-2.0",
  "Zlib",
]);

export interface PackageLicenseRecord {
  readonly name: string;
  readonly version: string;
  readonly license: string | undefined;
  readonly path: string;
}

export interface LicenseViolation {
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly reason: "missing-license" | "disallowed-license";
  readonly path: string;
}

interface RawPackageJson {
  name?: unknown;
  version?: unknown;
  license?: unknown;
  licenses?: unknown;
  private?: unknown;
}

/**
 * Evaluate a simple SPDX expression (single license, OR choice, or AND conjunction)
 * against the allowlist. Parentheses are stripped only when balancing outer groups.
 */
export function isAllowedLicense(
  expression: string,
  allowlist: ReadonlySet<string> = ALLOWED_SPDX_LICENSES,
): boolean {
  const normalized = expression.trim();
  if (!normalized) {
    return false;
  }

  const tokens = tokenizeSpdx(normalized);
  if (tokens.length === 0) {
    return false;
  }

  let index = 0;
  let syntaxValid = true;

  function parseOr(): boolean {
    let result = parseAnd();
    while (syntaxValid && tokens[index] === "OR") {
      index += 1;
      const right = parseAnd();
      result = result || right;
    }
    return result;
  }

  function parseAnd(): boolean {
    let result = parsePrimary();
    while (syntaxValid && tokens[index] === "AND") {
      index += 1;
      const right = parsePrimary();
      result = result && right;
    }
    return result;
  }

  function parsePrimary(): boolean {
    const token = tokens[index];
    if (token === undefined || token === ")" || token === "OR" || token === "AND") {
      syntaxValid = false;
      return false;
    }
    if (token === "(") {
      index += 1;
      const inner = parseOr();
      if (tokens[index] !== ")") {
        syntaxValid = false;
        return false;
      }
      index += 1;
      return inner;
    }
    index += 1;
    return allowlist.has(token);
  }

  const ok = parseOr();
  return syntaxValid && ok && index === tokens.length;
}

function tokenizeSpdx(expression: string): string[] {
  const spaced = expression.replaceAll("(", " ( ").replaceAll(")", " ) ");
  return spaced.split(/\s+/).filter((part) => part.length > 0);
}

function extractLicenseString(pkg: RawPackageJson): string | undefined {
  if (typeof pkg.license === "string") {
    return pkg.license;
  }
  if (
    typeof pkg.license === "object" &&
    pkg.license !== null &&
    "type" in pkg.license &&
    typeof pkg.license.type === "string"
  ) {
    return pkg.license.type;
  }
  if (Array.isArray(pkg.licenses)) {
    const types = pkg.licenses
      .map((entry) =>
        typeof entry === "object" &&
        entry !== null &&
        "type" in entry &&
        typeof entry.type === "string"
          ? entry.type
          : undefined,
      )
      .filter((item): item is string => item !== undefined);
    if (types.length > 0) {
      return types.join(" OR ");
    }
  }
  return undefined;
}

export function evaluateLicenses(
  records: readonly PackageLicenseRecord[],
  allowlist: ReadonlySet<string> = ALLOWED_SPDX_LICENSES,
): LicenseViolation[] {
  const violations: LicenseViolation[] = [];
  for (const record of records) {
    if (!record.license || record.license.trim().length === 0) {
      violations.push({
        name: record.name,
        version: record.version,
        license: "<missing>",
        reason: "missing-license",
        path: record.path,
      });
      continue;
    }
    if (!isAllowedLicense(record.license, allowlist)) {
      violations.push({
        name: record.name,
        version: record.version,
        license: record.license,
        reason: "disallowed-license",
        path: record.path,
      });
    }
  }
  return violations;
}

function collectFromNodeModulesDir(
  dir: string,
  visited: Set<string>,
  results: PackageLicenseRecord[],
): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry === ".bin" || entry === ".cache") {
      continue;
    }
    const fullPath = join(dir, entry);
    if (entry === ".pnpm") {
      collectFromPnpmStore(fullPath, visited, results);
      continue;
    }
    if (entry.startsWith("@")) {
      collectFromScopedDir(fullPath, visited, results);
      continue;
    }
    visitPackageDir(fullPath, visited, results);
  }
}

function collectFromPnpmStore(
  pnpmDir: string,
  visited: Set<string>,
  results: PackageLicenseRecord[],
): void {
  let entries: string[];
  try {
    entries = readdirSync(pnpmDir);
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry === "node_modules") {
      continue;
    }
    const innerModules = join(pnpmDir, entry, "node_modules");
    collectFromNodeModulesDir(innerModules, visited, results);
  }
}

function collectFromScopedDir(
  scopedDir: string,
  visited: Set<string>,
  results: PackageLicenseRecord[],
): void {
  let entries: string[];
  try {
    entries = readdirSync(scopedDir);
  } catch {
    return;
  }

  for (const entry of entries) {
    visitPackageDir(join(scopedDir, entry), visited, results);
  }
}

function visitPackageDir(
  pkgDir: string,
  visited: Set<string>,
  results: PackageLicenseRecord[],
): void {
  const manifestPath = join(pkgDir, "package.json");
  try {
    if (!statSync(manifestPath).isFile()) {
      return;
    }
  } catch {
    return;
  }

  let parsed: RawPackageJson;
  try {
    parsed = JSON.parse(readFileSync(manifestPath, "utf8")) as RawPackageJson;
  } catch {
    return;
  }

  if (parsed.private === true) {
    return;
  }

  const name = typeof parsed.name === "string" ? parsed.name : "";
  const version = typeof parsed.version === "string" ? parsed.version : "0.0.0";
  if (!name) {
    return;
  }

  const key = `${name}@${version}`;
  if (visited.has(key)) {
    return;
  }
  visited.add(key);

  results.push({
    name,
    version,
    license: extractLicenseString(parsed),
    path: manifestPath,
  });
}

export function collectInstalledPackages(rootDir: string): PackageLicenseRecord[] {
  const visited = new Set<string>();
  const results: PackageLicenseRecord[] = [];
  collectFromNodeModulesDir(join(rootDir, "node_modules"), visited, results);
  results.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  return results;
}

export function runLicenseCheck(rootDir: string): number {
  const records = collectInstalledPackages(rootDir);
  const violations = evaluateLicenses(records);

  if (violations.length > 0) {
    console.error("Dependency license check failed:");
    for (const v of violations) {
      console.error(`  - ${v.name}@${v.version} (${v.reason}: ${v.license}) [${v.path}]`);
    }
    return 1;
  }

  console.log(`License check OK (${records.length} packages checked).`);
  return 0;
}

const entryUrl = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : undefined;
if (entryUrl === import.meta.url) {
  process.exitCode = runLicenseCheck(process.cwd());
}
