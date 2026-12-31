#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const input = process.argv[2];
if (!input) {
  console.error("Usage: node skills/negar-slides/scripts/validate-deck.mjs <deck.md>");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const cliEntry = resolve(here, "../../../packages/cli/dist/cli.js");
const absInput = resolve(input);
const outDir = mkdtempSync(join(tmpdir(), "negar-skill-val-"));

try {
  const build = spawnSync(
    process.execPath,
    [cliEntry, "build", absInput, "--to", "pptx,html", "-o", outDir, "--no-highlight"],
    { encoding: "utf8" },
  );
  if (build.stdout) process.stdout.write(build.stdout);
  if (build.stderr) process.stderr.write(build.stderr);
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }

  const doctor = spawnSync(process.execPath, [cliEntry, "doctor", absInput, "--json"], {
    encoding: "utf8",
  });
  if (doctor.stdout) process.stdout.write(doctor.stdout);
  if (doctor.stderr) process.stderr.write(doctor.stderr);
  if (doctor.status !== 0) {
    process.exit(doctor.status ?? 1);
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
