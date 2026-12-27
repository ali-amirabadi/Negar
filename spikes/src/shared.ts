import { codeToTokens } from "shiki";

export const SLIDE_WIDTH_EMU = 12192000;
export const SLIDE_HEIGHT_EMU = 6858000;
export const SLIDE_WIDTH_IN = SLIDE_WIDTH_EMU / 914400;
export const SLIDE_HEIGHT_IN = SLIDE_HEIGHT_EMU / 914400;
export const EMU_PER_IN = 914400;

export function inToEmu(inches: number): number {
  return Math.round(inches * EMU_PER_IN);
}

export const COLORS = {
  ink: "1E1B4B",
  violet: "6D4AFF",
  turquoise: "14B8A6",
  saffron: "F5A524",
  paper: "FAF7F2",
  night: "0F0E1A",
  slate: "334155",
  muted: "64748B",
  white: "FFFFFF",
  codeText: "E2E8F0",
  borderLight: "DDD6FE",
} as const;

export const FONTS = {
  persian: "Vazirmatn",
  code: "JetBrains Mono",
} as const;

export const LRI = "\u2066";
export const PDI = "\u2069";
export const LRM = "\u200E";

export interface BiDiParagraphFixture {
  id: string;
  label: string;
  text: string;
}

export const SLIDE1_TITLE = "آزمایش دوجهته در PowerPoint (مقایسه‌ی سه روش)";
export const SLIDE1_SUBTITLE =
  "هر سه پاراگراف باید عبارت‌های فنی، پرانتزها، اعداد و نشانه‌گذاری را درست نمایش دهند. مشخص کنید کدام روش در PowerPoint ویندوز بی‌نقص است.";

export const SLIDE1_PARAGRAPHS: BiDiParagraphFixture[] = [
  {
    id: "raw",
    label: "۱) خام (بدون نشانگر جهت)",
    text: "خام: در تحلیل الگوریتم، ساختار std::vector<int> زمان دسترسی O(1) و مرتب‌سازی O(n log n) دارد؛ مقدار ۴۲ (معادل 42 در لاتین) و کران بالا (n - 1) را بررسی کن.",
  },
  {
    id: "isolates",
    label: "۲) ایزوله‌های Unicode (LRI/PDI)",
    text: `ایزوله: در تحلیل الگوریتم، ساختار ${LRI}std::vector<int>${PDI} زمان دسترسی ${LRI}O(1)${PDI} و مرتب‌سازی ${LRI}O(n log n)${PDI} دارد؛ مقدار ۴۲ (معادل ${LRI}42${PDI} در لاتین) و کران بالا ${LRI}(n - 1)${PDI} را بررسی کن.`,
  },
  {
    id: "lrm",
    label: "۳) نشانگر LRM (U+200E)",
    text: `با LRM: در تحلیل الگوریتم، ساختار ${LRM}std::vector<int>${LRM} زمان دسترسی ${LRM}O(1)${LRM} و مرتب‌سازی ${LRM}O(n log n)${LRM} دارد؛ مقدار ۴۲ (معادل ${LRM}42${LRM} در لاتین) و کران بالا ${LRM}(n - 1)${LRM} را بررسی کن.`,
  },
];

export const SLIDE1_BULLETS: string[] = [
  `تقسیم آرایه به دو نیمه‌ی برابر (${LRI}lo${PDI} تا ${LRI}mid${PDI} و ${LRI}mid + 1${PDI} تا ${LRI}hi${PDI})`,
  `مرتب‌سازی بازگشتی با پیچیدگی ${LRI}T(n) = 2T(n/2) + O(n)${PDI}`,
  `ادغام دو نیمه در آرایه‌ی کمکی: ${LRI}a[i] <= b[j]${PDI}؛ نتیجه ۱۲۳ است.`,
];

export const SLIDE2_TITLE = "بلوک کد چپ‌به‌راست با رنگ‌آمیزی Shiki و کامنت فارسی";
export const SLIDE2_CAPTION =
  "جهت کل بلوک کد LTR است، فونت لاتین JetBrains Mono و فونت کامنت فارسی Vazirmatn (a:cs).";

export const CODE_SAMPLE = `// پیاده‌سازی مرتب‌سازی ادغامی (Merge Sort)
void mergeSort(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int mid = lo + (hi - lo) / 2; // محاسبه‌ی نقطه‌ی میانی
    mergeSort(a, lo, mid);
    mergeSort(a, mid + 1, hi);
    merge(a, lo, mid, hi); // هزینه‌ی ادغام: O(n)
}`;

export const SLIDE3_TITLE = "آزمایش گذار اسلاید و دو انیمیشن کلیکی";
export const SLIDE3_SUBTITLE =
  "گذار ورود به این اسلاید Fade است. کلیک اول: Fade جعبه‌ی ۱. کلیک دوم: Fly In جعبه‌ی ۲ از پایین.";
export const SLIDE3_BOX1 = "گام ۱ (کلیک اول): نمایش با افکت Fade (presetID=10)";
export const SLIDE3_BOX2 = "گام ۲ (کلیک دوم): نمایش با افکت Fly In از پایین (presetID=2)";

export interface StyledCodeRun {
  text: string;
  color: string;
  bold: boolean;
  italic: boolean;
  isRtl: boolean;
}

const ARABIC_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u200C]/;

export function containsPersian(text: string): boolean {
  return ARABIC_SCRIPT_RE.test(text);
}

export function splitScriptRuns(
  text: string,
  color: string,
  bold: boolean,
  italic: boolean,
): StyledCodeRun[] {
  if (!text) return [];
  const runs: StyledCodeRun[] = [];
  let buf = "";
  let currentRtl = containsPersian(text[0] ?? "");

  for (const ch of text) {
    const chIsPersian = containsPersian(ch);
    const chIsNeutralSpace = ch === " " || ch === "\t";
    const nextRtl = chIsNeutralSpace ? currentRtl : chIsPersian;
    if (nextRtl !== currentRtl && buf.length > 0) {
      runs.push({ text: buf, color, bold, italic, isRtl: currentRtl });
      buf = ch;
      currentRtl = nextRtl;
    } else {
      buf += ch;
    }
  }
  if (buf.length > 0) {
    runs.push({ text: buf, color, bold, italic, isRtl: currentRtl });
  }
  return runs;
}

export async function tokenizeCodeSample(): Promise<StyledCodeRun[][]> {
  const result = await codeToTokens(CODE_SAMPLE, {
    lang: "java",
    theme: "github-dark",
  });

  return result.tokens.map((line) => {
    const lineRuns: StyledCodeRun[] = [];
    for (const token of line) {
      const hex = (token.color ?? "#E2E8F0").replace(/^#/, "").toUpperCase();
      const fontStyle = token.fontStyle ?? 0;
      const italic = (fontStyle & 1) !== 0;
      const bold = (fontStyle & 2) !== 0;
      lineRuns.push(...splitScriptRuns(token.content, hex, bold, italic));
    }
    return lineRuns;
  });
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function fixedZipDate(): Date {
  return new Date(Date.UTC(2020, 0, 1, 0, 0, 0));
}
