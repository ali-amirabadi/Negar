import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  collectInstalledPackages,
  evaluateLicenses,
  isAllowedLicense,
  runLicenseCheck,
} from "../scripts/check-licenses.ts";

const tempDirs: string[] = [];

function makeTempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "negar-license-test-"));
  tempDirs.push(dir);
  return dir;
}

function writeManifest(dir: string, manifest: Record<string, unknown>): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify(manifest), "utf8");
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("isAllowedLicense", () => {
  it("accepts single allowlisted licenses", () => {
    expect(isAllowedLicense("MIT")).toBe(true);
    expect(isAllowedLicense("Apache-2.0")).toBe(true);
    expect(isAllowedLicense("BSD-3-Clause")).toBe(true);
    expect(isAllowedLicense("ISC")).toBe(true);
  });

  it("evaluates OR and AND SPDX expressions with parentheses", () => {
    expect(isAllowedLicense("MIT OR Apache-2.0")).toBe(true);
    expect(isAllowedLicense("(MIT OR GPL-3.0-only)")).toBe(true);
    expect(isAllowedLicense("MIT AND BSD-2-Clause")).toBe(true);
    expect(isAllowedLicense("MIT AND GPL-3.0-only")).toBe(false);
    expect(isAllowedLicense("(GPL-3.0-only OR BSD-3-Clause) AND Apache-2.0")).toBe(true);
  });

  it("rejects empty, malformed, or disallowed expressions", () => {
    expect(isAllowedLicense("")).toBe(false);
    expect(isAllowedLicense("GPL-3.0-only")).toBe(false);
    expect(isAllowedLicense("UNLICENSED")).toBe(false);
    expect(isAllowedLicense("(MIT")).toBe(false);
    expect(isAllowedLicense("OR MIT")).toBe(false);
    expect(isAllowedLicense("AND MIT")).toBe(false);
    expect(isAllowedLicense("MIT OR")).toBe(false);
    expect(isAllowedLicense("MIT AND")).toBe(false);
    expect(isAllowedLicense("(MIT OR)")).toBe(false);
    expect(isAllowedLicense("MIT MIT")).toBe(false);
    expect(isAllowedLicense("MIT )")).toBe(false);
    expect(isAllowedLicense("()")).toBe(false);
  });
});

describe("evaluateLicenses", () => {
  it("flags missing and disallowed licenses", () => {
    const violations = evaluateLicenses([
      { name: "ok-pkg", version: "1.0.0", license: "MIT", path: "/a" },
      { name: "missing-pkg", version: "1.0.0", license: undefined, path: "/b" },
      { name: "copyleft-pkg", version: "2.0.0", license: "GPL-3.0-only", path: "/c" },
    ]);

    expect(violations).toEqual([
      {
        name: "missing-pkg",
        version: "1.0.0",
        license: "<missing>",
        reason: "missing-license",
        path: "/b",
      },
      {
        name: "copyleft-pkg",
        version: "2.0.0",
        license: "GPL-3.0-only",
        reason: "disallowed-license",
        path: "/c",
      },
    ]);
  });
});

describe("collectInstalledPackages and runLicenseCheck", () => {
  it("scans standard, scoped, and pnpm store packages while deduplicating and skipping private manifests", () => {
    const root = makeTempRoot();
    const nm = join(root, "node_modules");

    writeManifest(join(nm, "alpha"), { name: "alpha", version: "1.0.0", license: "MIT" });
    writeManifest(join(nm, "@scope", "beta"), {
      name: "@scope/beta",
      version: "2.0.0",
      license: { type: "Apache-2.0" },
    });
    writeManifest(join(nm, ".pnpm", "gamma@3.0.0", "node_modules", "gamma"), {
      name: "gamma",
      version: "3.0.0",
      licenses: [{ type: "ISC" }, { type: "GPL-3.0-only" }],
    });
    // Duplicate entry should be ignored once visited.
    writeManifest(join(nm, ".pnpm", "alpha@1.0.0", "node_modules", "alpha"), {
      name: "alpha",
      version: "1.0.0",
      license: "MIT",
    });
    // Private, nameless, .bin, .cache, and pnpm hoist node_modules entries are ignored.
    writeManifest(join(nm, "private-pkg"), {
      name: "private-pkg",
      version: "1.0.0",
      private: true,
    });
    writeManifest(join(nm, "nameless"), { version: "1.0.0", license: "MIT" });
    mkdirSync(join(nm, ".bin"), { recursive: true });
    mkdirSync(join(nm, ".cache"), { recursive: true });
    mkdirSync(join(nm, ".pnpm", "node_modules"), { recursive: true });
    mkdirSync(join(nm, "broken-json"), { recursive: true });
    writeFileSync(join(nm, "broken-json", "package.json"), "{invalid", "utf8");

    const records = collectInstalledPackages(root);
    expect(records.map((r) => `${r.name}@${r.version}:${r.license}`)).toEqual([
      "@scope/beta@2.0.0:Apache-2.0",
      "alpha@1.0.0:MIT",
      "gamma@3.0.0:ISC OR GPL-3.0-only",
    ]);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    expect(runLicenseCheck(root)).toBe(0);
    expect(logSpy).toHaveBeenCalledWith("License check OK (3 packages checked).");
  });

  it("returns 1 and logs violations when a disallowed package is installed", () => {
    const root = makeTempRoot();
    writeManifest(join(root, "node_modules", "bad"), {
      name: "bad",
      version: "0.1.0",
      license: "GPL-3.0-only",
    });

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(runLicenseCheck(root)).toBe(1);
    expect(errSpy).toHaveBeenCalled();
  });

  it("returns empty array when node_modules does not exist", () => {
    const root = makeTempRoot();
    expect(collectInstalledPackages(root)).toEqual([]);
  });
});
