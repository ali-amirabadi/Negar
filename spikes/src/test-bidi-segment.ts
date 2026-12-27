import assert from "node:assert/strict";
import * as fc from "fast-check";
import { segmentBidiRuns, type LangRun } from "./bidi-segment.ts";

const HIDDEN_BIDI_RE = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

function countHidden(str: string): number {
  return (str.match(HIDDEN_BIDI_RE) ?? []).length;
}

function assertInvariants(input: string, runs: LangRun[]): void {
  // 1. Exact lossless round-trip
  const joined = runs.map((r) => r.text).join("");
  assert.equal(joined, input, `Round-trip mismatch for input=${JSON.stringify(input)}`);

  // 2. Never introduces hidden BiDi control chars
  assert.equal(countHidden(joined), countHidden(input), "Unexpected hidden BiDi control char count");

  // 3. No empty runs and strictly alternating languages
  for (let i = 0; i < runs.length; i++) {
    const cur = runs[i]!;
    assert.ok(cur.text.length > 0, `Empty run at index ${i} for input=${JSON.stringify(input)}`);
    if (i > 0) {
      assert.notEqual(
        cur.lang,
        runs[i - 1]!.lang,
        `Adjacent runs share lang="${cur.lang}" at index ${i} for input=${JSON.stringify(input)}`,
      );
    }
  }

  // 4. Deterministic output
  assert.deepEqual(segmentBidiRuns(input, "fa-IR"), runs, "Output must be deterministic");
}

// Unit & edge-case tests
const exactCases: Array<{ name: string; input: string; expected: LangRun[] }> = [
  { name: "empty string", input: "", expected: [] },
  { name: "whitespace only", input: "   ", expected: [{ text: "   ", lang: "fa-IR" }] },
  {
    name: "generic type std::vector<int>",
    input: "ساختار std::vector<int> سریع است.",
    expected: [
      { text: "ساختار ", lang: "fa-IR" },
      { text: "std::vector<int>", lang: "en-US" },
      { text: " سریع است.", lang: "fa-IR" },
    ],
  },
  {
    name: "nested generic Map<String, List<Integer>>",
    input: "نوع Map<String, List<Integer>> است.",
    expected: [
      { text: "نوع ", lang: "fa-IR" },
      { text: "Map<String, List<Integer>>", lang: "en-US" },
      { text: " است.", lang: "fa-IR" },
    ],
  },
  {
    name: "Theta(n) Greek complexity",
    input: "زمان اجرا Θ(n) است.",
    expected: [
      { text: "زمان اجرا ", lang: "fa-IR" },
      { text: "Θ(n)", lang: "en-US" },
      { text: " است.", lang: "fa-IR" },
    ],
  },
  {
    name: "Greek Sigma and alpha with math operators",
    input: "مجموع Σ و ضریب α برای x ≤ y → z ≥ 0 است.",
    expected: [
      { text: "مجموع ", lang: "fa-IR" },
      { text: "Σ", lang: "en-US" },
      { text: " و ضریب ", lang: "fa-IR" },
      { text: "α", lang: "en-US" },
      { text: " برای ", lang: "fa-IR" },
      { text: "x ≤ y → z ≥ 0", lang: "en-US" },
      { text: " است.", lang: "fa-IR" },
    ],
  },
  {
    name: "nested English call f(g(x[0]))",
    input: "مقدار f(g(x[0])) چاپ می‌شود.",
    expected: [
      { text: "مقدار ", lang: "fa-IR" },
      { text: "f(g(x[0]))", lang: "en-US" },
      { text: " چاپ می‌شود.", lang: "fa-IR" },
    ],
  },
  {
    name: "nested Persian + English parens",
    input: "در (الگوریتم (Binary Search) سریع) ببین.",
    expected: [
      { text: "در (الگوریتم ", lang: "fa-IR" },
      { text: "(Binary Search)", lang: "en-US" },
      { text: " سریع) ببین.", lang: "fa-IR" },
    ],
  },
  {
    name: "unmatched open paren",
    input: "تابع (بدون بسته شدن",
    expected: [{ text: "تابع (بدون بسته شدن", lang: "fa-IR" }],
  },
  {
    name: "unmatched close paren",
    input: "پایان بدون باز شدن)",
    expected: [{ text: "پایان بدون باز شدن)", lang: "fa-IR" }],
  },
  {
    name: "unmatched quote",
    input: 'متن "گیومه‌ی ناقص',
    expected: [{ text: 'متن "گیومه‌ی ناقص', lang: "fa-IR" }],
  },
  {
    name: "emoji with Persian and digits",
    input: "عالی! 🚀 نتیجه ۱۰۰٪ درست است ✅",
    expected: [{ text: "عالی! 🚀 نتیجه ۱۰۰٪ درست است ✅", lang: "fa-IR" }],
  },
  {
    name: "empty attached brackets int[]",
    input: "آرایه‌ی int[] arr = {1, 2, 3}; است.",
    expected: [
      { text: "آرایه‌ی ", lang: "fa-IR" },
      { text: "int[] arr = {1, 2, 3}", lang: "en-US" },
      { text: "; است.", lang: "fa-IR" },
    ],
  },
  {
    name: "Persian parens wrapping English",
    input: "مرتب‌سازی ادغامی (Merge Sort) سریع است.",
    expected: [
      { text: "مرتب‌سازی ادغامی ", lang: "fa-IR" },
      { text: "(Merge Sort)", lang: "en-US" },
      { text: " سریع است.", lang: "fa-IR" },
    ],
  },
];

for (const tc of exactCases) {
  const actual = segmentBidiRuns(tc.input, "fa-IR");
  assertInvariants(tc.input, actual);
  assert.deepEqual(actual, tc.expected, `Case failed: ${tc.name}`);
}

// Property-based tests using fast-check
const mixedChars = [
  "ا", "ب", "پ", "س", "ل", "ی", "ک", "\u200C", "،", "؛", "؟", "٪", "۴", "۲",
  "a", "z", "A", "Z", "0", "9", "Θ", "Σ", "α", "≤", "≥", "→",
  " ", "\t", "(", ")", "[", "]", "{", "}", "<", ">", '"', "'", ":", ";", ".", ",",
  "/", "\\", "-", "+", "=", "&", "|", "%", "🚀", "✅",
];

const mixedStringArb = fc.array(fc.constantFrom(...mixedChars), { maxLength: 120 }).map((arr) => arr.join(""));

fc.assert(
  fc.property(mixedStringArb, (input) => {
    const runs = segmentBidiRuns(input, "fa-IR");
    assertInvariants(input, runs);
  }),
  { numRuns: 1000 },
);

// Arbitrary UTF-16 strings (including unusual Unicode, lone chars, symbols)
fc.assert(
  fc.property(fc.string({ maxLength: 200 }), (input) => {
    const runs = segmentBidiRuns(input, "fa-IR");
    assertInvariants(input, runs);
  }),
  { numRuns: 500 },
);

// Very long & deeply nested inputs must not stack overflow or crash
const deepNested = "(".repeat(200) + "x" + ")".repeat(200);
assertInvariants(deepNested, segmentBidiRuns(deepNested, "fa-IR"));
const longMixed = "ساختار std::vector<int> و Θ(n) ≤ Σ α → ".repeat(200);
assertInvariants(longMixed, segmentBidiRuns(longMixed, "fa-IR"));

console.log(`PASS: ${exactCases.length} exact unit cases + 1,500 fast-check property runs + stress tests.`);
