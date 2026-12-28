/**
 * Browser-safe starter and Iranian academic Markdown presentation templates.
 * Zero `node:` imports and zero third-party copyrighted university emblems.
 */
export interface DeckTemplate {
  readonly id: string;
  readonly name: string;
  readonly nameFa: string;
  readonly description: string;
  readonly category: "starter" | "academic";
  readonly recommendedTheme: "negar-light" | "negar-dark";
  readonly markdown: string;
}

const DEFAULT_TEMPLATE: DeckTemplate = {
  id: "default",
  name: "Starter Deck",
  nameFa: "قالب پایه",
  description: "Minimal Persian-first deck with bullets, code with Persian comments, and notes.",
  category: "starter",
  recommendedTheme: "negar-light",
  markdown: `---
title: ارائه‌ی نمونه با نگار
author: نام ارائه‌دهنده
date: jalali
lang: fa
digits: persian
theme: negar-light
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

ساخته‌شده با Markdown فارسی‌اول — خروجی PPTX، HTML آفلاین و PDF

---

## نکات کلیدی {transition=push-left}

- نوشتار راست‌به‌چپ واقعی همراه با عبارات فنی مثل O(n log n) {anim=fade-up click}
- کد و کامنت فارسی در یک گروه واحد {anim=fade with delay=0.2s}
- انیمیشن و گذار بومی در PowerPoint و HTML آفلاین {anim=appear click}

---

## نمونه‌ی کد

\`\`\`java {anim=fade-up click highlight="2"}
int mid = (lo + hi) / 2; // محاسبه‌ی میانه
String msg = "سلام نگار"; // توضیح فارسی کنار رشته
merge(a, lo, mid, hi); // ادغام نهایی
\`\`\`

::: notes
این یادداشت سخنران در نمای Presenter یا کلید N در HTML نمایش داده می‌شود.
:::
`,
};

const LECTURE_TEMPLATE: DeckTemplate = {
  id: "lecture",
  name: "University Lecture",
  nameFa: "اسلاید درس دانشگاهی",
  description:
    "Structured lecture deck with TOC, comparison, math, highlighted code, and timeline.",
  category: "academic",
  recommendedTheme: "negar-light",
  markdown: `---
title: جلسه‌ی ۱ — مرتب‌سازی ادغامی
author: نام مدرس | نام دانشگاه / دانشکده
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "ساختمان داده و الگوریتم‌ها"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
# logo: ./logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

ساختمان داده و الگوریتم‌ها — {{date}}

---

## فهرست مطالب {layout=toc}

---

## ایده‌ی اصلی: تقسیم و حل

::: columns 55/45
- آرایه را به دو نیمه‌ی برابر تقسیم می‌کنیم {anim=fade-up click}
- هر نیمه را به‌صورت بازگشتی مرتب می‌کنیم {anim=fade-up click}
- دو نیمه‌ی مرتب را در زمان $O(n)$ ادغام می‌کنیم {anim=fade-up click}
+++
| معیار | مقدار |
|---|---|
| بدترین زمان | $O(n \\log n)$ |
| میانگین زمان | $O(n \\log n)$ |
| حافظه‌ی کمکی | $O(n)$ |
:::

---

## رابطه‌ی بازگشتی

$$
T(n) = 2T\\left(\\frac{n}{2}\\right) + O(n) \\implies T(n) = O(n \\log n)
$$

::: notes
قضیه‌ی اصلی (Master Theorem) را با $a=2$، $b=2$ و $f(n)=O(n)$ روی تخته حل کنید.
:::

---

## مقایسه‌ی مرتب‌سازی ادغامی و سریع

::: comparison 50/50
### مرتب‌سازی ادغامی (Merge Sort)
- بدترین زمان: $O(n \\log n)$
- پایدار: بله
- مناسب برای لیست پیوندی
+++
### مرتب‌سازی سریع (Quick Sort)
- بدترین زمان: $O(n^2)$
- درجا (In-place): بله
- کارایی عالی در حافظه‌ی نهان
:::

---

## شبه‌کد ادغام {transition=wipe-right}

\`\`\`java {anim=fade-up click duration=0.6s highlight="2"}
int mid = (lo + hi) / 2; // نقطه‌ی میانی
sort(a, lo, mid); // مرتب‌سازی نیمه‌ی چپ
sort(a, mid + 1, hi); // مرتب‌سازی نیمه‌ی راست
merge(a, lo, mid, hi); // ادغام دو نیمه
\`\`\`

---

## سیر تاریخی الگوریتم‌های مرتب‌سازی

::: timeline
- ۱۹۴۵ | معرفی Merge Sort
- ۱۹۵۹ | معرفی Shell Sort
- ۱۹۶۱ | طراحی Quicksort
- ۲۰۰۲ | معرفی Timsort
:::
`,
};

const THESIS_DEFENSE_TEMPLATE: DeckTemplate = {
  id: "thesis-defense",
  name: "Thesis Defense",
  nameFa: "دفاع پایان‌نامه",
  description:
    "Iranian university thesis defense template with TOC, literature comparison, math, results, and timeline.",
  category: "academic",
  recommendedTheme: "negar-light",
  markdown: `---
title: عنوان پایان‌نامه یا رساله
author: نام دانشجو
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "جلسه‌ی دفاع پایان‌نامه | نام دانشگاه / دانشکده"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
# logo: ./logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

پژوهشگر: {{author}} — استاد راهنما: نام استاد — {{date}}

---

## فهرست مطالب {layout=toc}

---

## بیان مسئله و انگیزه

- تعریف دقیق مسئله و اهمیت آن در کاربرد واقعی {anim=fade-up click}
- چالش‌های اصلی روش‌های فعلی (دقت، مقیاس‌پذیری یا هزینه) {anim=fade-up click}
- پرسش اصلی پژوهش و اهداف مشخص این پایان‌نامه {anim=fade-up click}

::: notes
در ۱ تا ۲ دقیقه مسئله را با یک مثال ملموس برای داوران روشن کنید.
:::

---

## مقایسه‌ی پیشینه‌ی پژوهش

::: comparison 50/50
### روش‌های پیشین
- وابستگی زیاد به تنظیم دستی پارامترها
- افت دقت روی داده‌های حجیم یا نویزی
- هزینه‌ی پردازشی بالا در فاز استنتاج
+++
### رویکرد پیشنهادی
- مدل‌سازی خودکار با پیچیدگی کنترل‌شده
- پایداری مناسب در برابر داده‌های چالش‌برانگیز
- قابلیت تفسیرپذیری و بازتولید نتایج
:::

---

## روش‌شناسی و مدل ریاضی

هدف بهینه‌سازی مدل پیشنهادی به‌صورت زیر تعریف می‌شود:

$$
\\min_{\\theta} \\; \\frac{1}{N} \\sum_{i=1}^{N} \\mathcal{L}\\bigl(f_{\\theta}(x_i), y_i\\bigr) + \\lambda \\|\\theta\\|_2^2
$$

- پیش‌پردازش داده‌ها و تعریف معیارهای ارزیابی
- معماری پیشنهادی و تحلیل پیچیدگی زمانی $O(n \\log n)$

---

## نتایج آزمایش‌ها

| روش | دقت (F1) | زمان اجرا (ms) | حافظه (MB) |
|---|---|---|---|
| روش پایه ۱ | 82.4% | 145 | 512 |
| روش پایه ۲ | 86.1% | 118 | 480 |
| **روش پیشنهادی** | **91.8%** | **74** | **310** |
{anim=fade-up click}

---

## زمان‌بندی انجام پژوهش

::: timeline
- پاییز ۱۴۰۴ | مرور ادبیات و تعریف مسئله
- زمستان ۱۴۰۴ | طراحی مدل و پیاده‌سازی اولیه
- بهار ۱۴۰۵ | ارزیابی آزمایشی و تحلیل نتایج
- تابستان ۱۴۰۵ | نگارش پایان‌نامه و دفاع
:::

---

## نوآوری‌ها و کارهای آینده

- ارائه‌ی الگوریتم پیشنهادی با بهبود قابل توجه نسبت به روش‌های پایه
- انتشار کد منبع و مجموعه‌داده‌ی ارزیابی برای بازتولیدپذیری
- گسترش روش به سناریوهای بلادرنگ و داده‌های چندوجهی در پژوهش‌های آتی

---

## سپاس و پرسش‌وپاسخ {layout=quote}

> از توجه و راهنمایی استادان محترم و داوران گرامی صمیمانه سپاسگزارم.
>
> — {{author}} | {{date}}
`,
};

const PAPER_PRESENTATION_TEMPLATE: DeckTemplate = {
  id: "paper-presentation",
  name: "Paper Presentation",
  nameFa: "ارائه‌ی مقاله",
  description:
    "Academic paper seminar deck with key takeaway quote, baseline comparison, math, and ablation table.",
  category: "academic",
  recommendedTheme: "negar-dark",
  markdown: `---
title: عنوان مقاله (نام کنفرانس یا ژورنال)
author: نام ارائه‌دهنده
date: jalali
lang: fa
digits: persian
theme: negar-dark
header: "سمینار ارائه‌ی مقاله | نام درس یا گروه پژوهشی"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
# logo: ./logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

نویسندگان مقاله — محل انتشار و سال — ارائه‌دهنده: {{author}}

---

## فهرست مطالب {layout=toc}

---

## ایده‌ی محوری مقاله {layout=quote}

> یک جمله‌ی کوتاه که دستاورد اصلی مقاله و تفاوت کلیدی آن را خلاصه می‌کند.
>
> — نام نویسندگان مقاله

---

## روش‌های پیشین در برابر روش مقاله

::: comparison 50/50
### وضعیت قبلی
- نیازمند داده‌ی برچسب‌دار گسترده
- پیچیدگی محاسباتی $O(n^2)$
- ضعف در تعمیم به دامنه‌ی جدید
+++
### نوآوری مقاله
- آموزش کارآمد با نمونه‌های محدود
- کاهش پیچیدگی به $O(n \\log n)$
- بهبود محسوس روی معیارهای استاندارد
:::

---

## فرمول‌بندی اصلی

$$
\\operatorname{Attention}(Q, K, V) = \\operatorname{softmax}\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right) V
$$

- توضیح شهودی نقش ماتریس‌های $Q$، $K$ و $V$ در مدل
- اثر ضریب نرمال‌سازی $\\sqrt{d_k}$ بر پایداری گرادیان

---

## نتایج تجربی و مطالعه‌ی حذفی

| پیکربندی | مجموعه‌داده‌ی A | مجموعه‌داده‌ی B | نرخ عبور |
|---|---|---|---|
| مدل پایه | 78.2 | 74.5 | 1.0x |
| بدون جزء کلیدی | 80.9 | 77.1 | 1.2x |
| **مدل کامل مقاله** | **85.6** | **82.4** | **1.5x** |
{anim=fade-up click}

---

## محدودیت‌ها و جمع‌بندی

- **نقطه‌ی قوت:** طراحی ساده، نتایج قابل بازتولید و هزینه‌ی محاسباتی پایین
- **محدودیت:** آزمایش‌نشدن روی داده‌های فارسی یا شرایط توزیع متفاوت
- **پرسش برای بحث:** این ایده چگونه برای مسئله‌ی پژوهشی ما بومی‌سازی می‌شود؟
`,
};

const LAB_REPORT_TEMPLATE: DeckTemplate = {
  id: "lab-report",
  name: "Lab Report",
  nameFa: "گزارش آزمایشگاه",
  description:
    "University lab report deck with objectives, theory formula, code snippet, measurements table, and analysis.",
  category: "academic",
  recommendedTheme: "negar-light",
  markdown: `---
title: گزارش آزمایش شماره‌ی ۱ — عنوان آزمایش
author: نام اعضای گروه
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "گزارش آزمایشگاه | نام دانشگاه / دانشکده"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
# logo: ./logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

نام درس — اعضای گروه: {{author}} — {{date}}

---

## فهرست مطالب {layout=toc}

---

## هدف و تجهیزات آزمایش

- **هدف اصلی:** بررسی رفتار سیستم و مقایسه‌ی نتیجه‌ی عملی با مدل نظری {anim=fade-up click}
- **تجهیزات / نرم‌افزار:** ابزار اندازه‌گیری، زبان برنامه‌نویسی و محیط اجرا {anim=fade-up click}
- **شرایط محیطی:** دما، فرکانس نمونه‌برداری یا مشخصات سخت‌افزار آزمون {anim=fade-up click}

---

## مبانی نظری

رابطه‌ی مورد انتظار برای محاسبه‌ی خطای نسبی و مقدار نظری:

$$
E_{\\text{rel}} = \\frac{|x_{\\text{measured}} - x_{\\text{theory}}|}{|x_{\\text{theory}}|} \\times 100\\%
$$

---

## کد پردازش داده‌ها

\`\`\`python {anim=fade-up click highlight="3"}
def relative_error(measured, theory):
    diff = abs(measured - theory) # اختلاف مطلق
    return (diff / abs(theory)) * 100.0 # خطای نسبی برحسب درصد
\`\`\`

---

## جدول اندازه‌گیری‌ها

| ردیف | مقدار نظری | مقدار عملی | خطای نسبی |
|---|---|---|---|
| ۱ | 10.0 | 9.8 | 2.0% |
| ۲ | 20.0 | 19.5 | 2.5% |
| ۳ | 30.0 | 29.4 | 2.0% |
{anim=fade-up click}

---

## تحلیل و مقایسه‌ی نتایج

::: comparison 50/50
### مشاهدات عملی
- روند منحنی با پیش‌بینی نظری سازگار است
- میانگین خطای نسبی حدود ۲.۱۷ درصد ثبت شد
- بیشترین انحراف در بازه‌ی میانی رخ داد
+++
### منابع خطای احتمالی
- دقت محدود ابزار اندازه‌گیری و گردکردن ارقام
- تأخیر زمان‌بندی یا نویز محیطی هنگام نمونه‌برداری
- فرض‌های ساده‌ساز در مدل ریاضی
:::

---

## جمع‌بندی

- اهداف آزمایش با خطای قابل قبول محقق شد.
- تکرار بیشتر آزمایش و کالیبراسیون ابزار دقت نتایج را افزایش می‌دهد.
`,
};

export const DEFAULT_TEMPLATE_ID = "default";

const TEMPLATE_LIST: readonly DeckTemplate[] = [
  DEFAULT_TEMPLATE,
  LECTURE_TEMPLATE,
  THESIS_DEFENSE_TEMPLATE,
  PAPER_PRESENTATION_TEMPLATE,
  LAB_REPORT_TEMPLATE,
];

export const templates: Readonly<Record<string, DeckTemplate>> = {
  [DEFAULT_TEMPLATE.id]: DEFAULT_TEMPLATE,
  [LECTURE_TEMPLATE.id]: LECTURE_TEMPLATE,
  [THESIS_DEFENSE_TEMPLATE.id]: THESIS_DEFENSE_TEMPLATE,
  [PAPER_PRESENTATION_TEMPLATE.id]: PAPER_PRESENTATION_TEMPLATE,
  [LAB_REPORT_TEMPLATE.id]: LAB_REPORT_TEMPLATE,
};

/** Return all built-in starter and academic presentation templates in display order. */
export function listTemplates(): DeckTemplate[] {
  return [...TEMPLATE_LIST];
}

/** Look up a built-in template by kebab-case ID (`default`, `lecture`, `thesis-defense`, `paper-presentation`, `lab-report`). */
export function getTemplate(id: string): DeckTemplate | undefined {
  return Object.hasOwn(templates, id) ? templates[id] : undefined;
}
