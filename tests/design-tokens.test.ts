import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NEGAR_UI_TOKENS } from "../packages/themes/src/design-tokens.ts";

describe("docs/design/tokens.json parity", () => {
  it("matches NEGAR_UI_TOKENS from @negar/themes exactly", () => {
    const raw = readFileSync(resolve(import.meta.dirname, "../docs/design/tokens.json"), "utf8");
    const json = JSON.parse(raw) as unknown;
    expect(json).toEqual(NEGAR_UI_TOKENS);
  });
});
