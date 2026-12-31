<p align="center">
  <img src="assets/brand/negar-logo.svg" alt="لوگوی نگار" width="96" height="96">
</p>

<h1 align="center">نگار (Negar)</h1>

<p align="center" dir="rtl">
  <strong>کامپایلر ارائه‌ی فارسی‌اول مبتنی بر Markdown — متن ساده بنویسید، PowerPoint قابل ویرایش، HTML آفلاین و PDF برداری تحویل بگیرید.</strong>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> · <a href="README.fa.md"><strong>فارسی</strong></a>
</p>

<p align="center">
  <a href="https://github.com/ali-amirabadi/Negar/actions/workflows/ci.yml"><img src="https://github.com/ali-amirabadi/Negar/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/ali-amirabadi/Negar/actions/workflows/codeql.yml"><img src="https://github.com/ali-amirabadi/Negar/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="https://github.com/ali-amirabadi/Negar/releases/tag/v1.0.0-rc.1"><img src="https://img.shields.io/github/v/release/ali-amirabadi/Negar?include_prereleases&label=release&color=6D4AFF" alt="آخرین انتشار"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/ali-amirabadi/Negar?color=14B8A6" alt="مجوز MIT"></a>
</p>

<p align="center">
  <img src="assets/media/negar-teaser.gif" alt="تیزر نگار — تبدیل Markdown فارسی به ارائه‌ی انیمیشنی" width="640">
</p>

<div dir="rtl">

> **وضعیت انتشار:** نگار فعلاً فقط از طریق [GitHub Releases](https://github.com/ali-amirabadi/Negar/releases) به‌صورت سورس منتشر شده است (نسخه‌ی پایدار `v0.2.0` و پیش‌انتشار `v1.0.0-rc.1`، به‌همراه فایل قابل نصب `negar-0.11.2.vsix` برای VS Code). **هیچ بسته‌ای در npm، VS Code Marketplace یا Open VSX منتشر نشده** و سایت مستندات هم deploy نشده است. نام **Negar** موقتی است و پیش از نخستین انتشار عمومی بررسی خواهد شد.

---

## نگار چیست و چه مشکلی را حل می‌کند؟

ساختن ارائه‌ی فنی فارسی همیشه پرزحمت بوده است: ترکیب متن راست‌به‌چپ با عبارت‌های انگلیسی (`std::vector<int>` و `O(n log n)`)، پرچم‌های خط فرمان (`--plugin` و `-v`)، کامنت‌های فارسی داخل کد و فرمول‌های ریاضی به‌راحتی جهت، پرانتز و نقطه‌گذاری را به‌هم می‌ریزد. از طرف دیگر، ساخت دستی انیمیشن در PowerPoint زمان‌بر است و فایل دودویی `.pptx` در Git به‌درستی مقایسه و مدیریت نمی‌شود.

نگار یک فایل متنی Markdown را به یک نمایش میانی واحد (**`Deck IR`**) تبدیل می‌کند و تمام خروجی‌ها را از همین مدل می‌سازد:

1. **موتور واقعی RTL و BiDi ([ADR-0002](docs/adr/0002-pptx-bidi-strategy.md)):** در HTML از Unicode Directional Isolates (`LRI`/`RLI`+`PDI`) استفاده می‌شود، اما در PPTX به‌جای کاراکترهای کنترلی پنهان (که در PowerPoint ویندوز به‌شکل مربع خط‌چین دیده می‌شوند و متن را وارونه می‌کنند)، قطعه‌های پیوسته‌ی `fa-IR` و `en-US` تولید می‌شود. توکن‌هایی مثل `--plugin`، `-v`، `-O2`، `./src/index.ts` و `C++` حتی بدون بک‌تیک سالم می‌مانند و خط تیره‌ی معمولی فارسی هم تغییر نمی‌کند.
2. **خروجی بومی و قابل ویرایش PPTX — نه تصویر تخت ([ADR-0001](docs/adr/0001-pptx-generation-strategy.md)):** نویسنده‌ی مستقیم OOXML با `fflate` جعبه‌های متن قابل ویرایش، فرمول‌های بومی OMML، سرصفحه و پاصفحه روی Slide Master، فلش‌های چسبیده‌ی Mermaid، نمودارهای دارای فایل `.xlsx` داخلی، QR برداری و انیمیشن‌ها و Morph واقعی PowerPoint را می‌سازد.
3. **کاملاً آفلاین و سازگار با Git:** صفر درخواست شبکه در HTML، PDF و پیش‌نمایش VS Code، محدودسازی امن مسیرهای فایل به ریشه‌ی پروژه، و نگهداری تمام ارائه‌ها به‌صورت متن ساده در Git.

---

## از Markdown تا خروجی واقعی PowerPoint

</div>

<table dir="rtl">
  <tr>
    <th width="46%">ورودی Markdown</th>
    <th width="54%">خروجی واقعی PowerPoint 16.0</th>
  </tr>
  <tr>
    <td dir="ltr">

````markdown
---
title: مرتب‌سازی ادغامی
author: ساختمان داده و الگوریتم‌ها
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "ساختمان داده و الگوریتم‌ها"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
progressBar: true
---

## مرتب‌سازی ادغامی (Merge Sort)

پیاده‌سازی در C++ با `std::vector<int>` و رابطه‌ی بازگشتی $T(n) = 2T(n/2) + O(n)$ است.

- تقسیم آرایه به دو نیمه‌ی برابر {anim=fade-up click}
- مرتب‌سازی بازگشتی و ادغام خطی در زمان O(n) {anim=fade-up click}

```cpp
int mid = (lo + hi) / 2; // محاسبه‌ی نقطه‌ی میانی
merge(a, lo, mid, hi);   // ادغام دو نیمه‌ی مرتب
```
````

</td>
    <td align="center">
      <img src="assets/media/showcase-hero.png" alt="خروجی واقعی PowerPoint 16.0 برای اسلاید نمونه‌ی مرتب‌سازی ادغامی" width="100%">
      <br>
      <sub>خروجی مستقیم <code>negar build</code> و <code>negar verify</code> در PowerPoint 16.0 ویندوز.</sub>
    </td>
  </tr>
</table>

<div dir="rtl">

<details>
<summary><strong>نمونه‌های واقعی دیگر از خروجی PowerPoint 16.0 در <code>examples/</code></strong></summary>

<br>

| قابلیت | خروجی واقعی PowerPoint 16.0 |
|---|---|
| گام‌های کد و توضیح فارسی ([`ce-stage1-pipeline-sample.md`](examples/ce-stage1-pipeline-sample.md)) | <img src="assets/media/sample-code-steps.png" alt="گام‌های کد و توضیح فارسی در PowerPoint 16.0" width="460"> |
| فلوچارت بومی Mermaid ([`ce-stage2-complete-sample.md`](examples/ce-stage2-complete-sample.md)) | <img src="assets/media/sample-mermaid.png" alt="فلوچارت بومی Mermaid در PowerPoint 16.0" width="460"> |
| نمودار میله‌ای CSV با `.xlsx` داخلی ([`ce-stage2-complete-sample.md`](examples/ce-stage2-complete-sample.md)) | <img src="assets/media/sample-chart.png" alt="نمودار میله‌ای CSV در PowerPoint 16.0" width="460"> |
| دیاگرام حافظه‌ی پشته و هیپ ([`ce-stage3-morph-memory-algo-sample.md`](examples/ce-stage3-morph-memory-algo-sample.md)) | <img src="assets/media/sample-memory.png" alt="دیاگرام Stack و Heap در PowerPoint 16.0" width="460"> |
| نمایش مرحله‌به‌مرحله‌ی گراف BFS ([`ce-stage3-morph-memory-algo-sample.md`](examples/ce-stage3-morph-memory-algo-sample.md)) | <img src="assets/media/sample-bfs.png" alt="نمایش گراف BFS در PowerPoint 16.0" width="460"> |
| کد QR برداری آفلاین ([`ce-stage2-complete-sample.md`](examples/ce-stage2-complete-sample.md)) | <img src="assets/media/sample-qr.png" alt="کد QR برداری آفلاین در PowerPoint 16.0" width="460"> |

</details>

---

## امکانات نگار

تمام موارد زیر همین الان در مخزن پیاده‌سازی شده‌اند. برای دیدن مثال‌های کامل، بخش‌های جمع‌شونده را باز کنید.

### سینتکس و چیدمان

- جداکننده‌ی اسلاید `---` پیش از قواعد Setext در Markdown پردازش می‌شود (جداکننده‌های داخل بلوک کد و directiveها را نادیده می‌گیرد).
- کلیدهای frontmatter: `title`، `subtitle`، `author`، `date` (شامل `jalali` و `jalali:YYYY-MM-DD`)، `lang` (`fa` | `en`)، `dir` (`rtl` | `ltr` | `auto`)، `digits` (`persian` | `latin` | `auto`)، `theme` (`negar-light` | `negar-dark` | مسیر نسبی `.yaml`/`.yml`/`.json`)، `aspectRatio` (`16:9` | `4:3`)، `header`، `footer`، `logo`، `progressBar`، `transition`، `bibliography` و `citationStyle` (`ieee` | `apa`).
- **۱۳ چیدمان:** `title`، `content`، `two-column`، `image`، `table`، `code`، `comparison`، `full-bleed`، `quote`، `timeline`، `toc` (با لینک داخلی قابل کلیک به اسلایدها)، `quiz` و `blank`.
- **Directiveها:** `::: columns 60/40`، `::: comparison 50/50`، `::: timeline`، `::: quiz`، `::: chart`، `::: memory`، `::: algorithm mergesort|bfs`، `::: qr`، `::: mermaid` (`::: diagram`)، `::: only slide|handout`، `::: notes` و `@include ./part.md` (محدود به ریشه‌ی پروژه).
- **Slide Master و chrome:** سرصفحه، پاصفحه، لوگوی محلی (PNG/JPEG در PPTX و PNG/JPEG/SVG در HTML/PDF)، شمارنده‌ی بومی `<a:fld type="slidenum">`، نوار پیشرفت RTL/LTR و غیرفعال‌سازی per-slide با `{chrome=false}`، `{no-chrome}`، `{header=false}`، `{footer=false}`، `{logo=false}` و `{progress=false}`.

<details>
<summary><strong>مثال: چیدمان، ستون‌ها، خط زمان، کنترل chrome و <code>@include</code></strong></summary>

</div>

<div dir="ltr">

```markdown
## مقایسه‌ی دو روش {layout=comparison transition=fade}

::: comparison 50/50
### روش اول
- پیاده‌سازی سریع‌تر
+++
### روش دوم
- مقیاس‌پذیری بهتر
:::

---

## زمان‌بندی پروژه

::: timeline
- ۱۴۰۳ | تعریف مسئله
- ۱۴۰۴ | پیاده‌سازی اولیه
- ۱۴۰۵ | نسخه‌ی کاندید
:::

---

## اسلاید ساده بدون سرصفحه {no-chrome}

@include ./appendix.md

::: notes
یادداشت ارائه در اسلاید نمایش داده نمی‌شود و در HTML با کلید N باز می‌شود.
:::
```

</div>

<div dir="rtl">

</details>

### فارسی و BiDi

- تشخیص خودکار جهت هر پاراگراف (`fa`/`en`) همراه با override صریح `{dir=rtl}` و `{dir=ltr}` و آینه‌سازی خودکار چیدمان‌ها در RTL (`comparison`، `timeline`، `toc`، `memory` و نوار پیشرفت).
- **استراتژی جداگانه و امن برای هر خروجی ([ADR-0002](docs/adr/0002-pptx-bidi-strategy.md)):** HTML/PDF از isolateهای `LRI`/`RLI`+`PDI` استفاده می‌کنند؛ PPTX از قطعه‌های تمیز `fa-IR`/`en-US` بدون هیچ کاراکتر کنترلی پنهان استفاده می‌کند.
- سالم‌نگه‌داشتن توکن‌های لاتین بدون بک‌تیک: `std::vector<int>`، `O(n log n)`، `C++`، `42%`، `--plugin`، `-v`، `-O2`، `./src/index.ts`، `../config.yaml`، `/usr/bin/node`، `~/negar`، `.env` و مسیرهای ویندوز — بدون تغییر خط تیره‌ی معمولی فارسی و فاصله‌دار.
- تنظیم نمایش ارقام با `digits: persian | latin | auto` (عبارت‌های فنی لاتین و یونانی دست‌نخورده می‌مانند).
- **نرمال‌سازی فقط روی IR:** تبدیل `ي`/`ى`/`ك` عربی به `ی`/`ک` فارسی و `<< >>` به `«»` فقط در `Deck IR` انجام می‌شود و فایل `.md` فقط با اجرای صریح `negar lint --fix` ویرایش می‌شود (کد، ریاضی، frontmatter و URLها هرگز دستکاری نمی‌شوند).
- هشدار غیرتخریبی نیم‌فاصله (`NEG-LINT-002`) همراه با quick fix در LSP.
- تبدیل خالص تاریخ خورشیدی (`date: jalali` یا `date: jalali:YYYY-MM-DD`) و متغیرهای قالب: `{{title}}`، `{{subtitle}}`، `{{author}}`، `{{date}}`، `{{slide}}` و `{{total}}`.

### انیمیشن و Morph

- **انیمیشن‌های ورود:** `appear`، `fade`، نسخه‌های جهت‌دار `fade-up`/`fade-down`/`fade-left`/`fade-right` (نگاشت به **Float In** در PowerPoint، نه Fade ساده)، و `fly`/`fly-up`/`fly-down`/`fly-left`/`fly-right` (**Fly In**).
- **زمان‌بندی:** `click`، `with`، `after` (یا `after=0.3s`)، `delay=0.2s` و `duration=0.6s`.
- نمایش بولت‌به‌بولت لیست‌ها، انیمیشن جدول‌های GFM با `{anim=...}` و جابه‌جایی هماهنگ بلوک کد با کامنت فارسی.
- **گذارهای اسلاید:** `none`، `fade`، `push`، `wipe` (با پسوندهای `-left`/`-right`/`-up`/`-down`)، `split`، `cut` و **`morph`** (`p159:morph` در PPTX با fallback روی `fade` و FLIP با Web Animations در HTML با احترام به `prefers-reduced-motion`).
- اتصال هوشمند عناصر مشترک بین دو اسلاید با `morph=<id>`.

</div>

<div dir="ltr">

```markdown
## گام اول {transition=morph morph=stage_title}

- نکته‌ی اول {anim=fade-up click}
- نکته‌ی دوم {anim=fade with delay=0.2s}
- نکته‌ی سوم {anim=fly-left after=0.3s}
```

</div>

<div dir="rtl">

### کد و آموزش

- **رنگ‌آمیزی کد با Shiki** در PPTX، HTML، PDF و پیش‌نمایش VS Code؛ تم روشن یا تاریک بر اساس روشنایی واقعی `codeBackground` انتخاب می‌شود تا کنتراست توکن‌ها همیشه `>= 4.5:1` (WCAG AA) باشد. کد درون‌خطی روی پس‌زمینه‌های تاریک و `full-bleed` با رنگ پرکنتراست `#C4B5FD` نمایش داده می‌شود.
- **کامنت فارسی درون‌خطی در PPTX (روش ۳):** در گروه `<p:grpSp>` با فونت صریح `Courier New` (نسبت عرض `0.6001` روی ASCII و ۳۱ از ۳۱ گلیف فارسی)، با محاسبه‌ی دقیق فاصله‌ی تب ۴-ستونه (`\t`) و نویسه‌های فارسی داخل رشته‌ها. کامنت‌های `//` در زبان `asm` نیز پشتیبانی می‌شوند.
- **گام‌های کد و توضیح فارسی:** `highlight="2"`، `steps="1|2-3|4"` و `callout="1: شرط پایه | 4: فراخوانی بازگشتی"`.
- **خواندن کد از فایل (sandboxed):** `` ```c {src="./assets/pipeline-hazard.c" lines=1-19} `` محدود به ریشه‌ی پروژه (`NEG-ASSET-001` / `NEG-CODE-001`).
- **اسلاید کوییز تعاملی:** `::: quiz` با سؤال، گزینه‌ها، `answer:` و `explanation:` که با کلیک نمایش داده می‌شود (در PDF با `--pdf-steps` روی صفحه‌ی دوم می‌آید).
- **خروجی هم‌زمان اسلاید و جزوه:** `::: only slide` و `::: only handout` با `--mode slide|handout` (در حالت جزوه پسوند `-handout` اضافه می‌شود).

<details>
<summary><strong>مثال: گام‌های کد، <code>callout</code>، خواندن از فایل، کوییز و جزوه</strong></summary>

</div>

<div dir="ltr">

````markdown
```ts {steps="1-2|3-4" callout="2: شرط پایه | 3: فراخوانی بازگشتی"}
function fact(n: number): number {
  if (n <= 1) return 1;
  return n * fact(n - 1);
}
```

```c {src="./assets/pipeline-hazard.c" lines=1-10}
```

::: quiz
question: پیچیدگی زمانی بدترین حالت مرتب‌سازی ادغامی چیست؟
- الف) O(n)
- ب) O(n log n)
- ج) O(n^2)
answer: ب
explanation: در هر سطح درخت بازگشت O(n) کار انجام می‌شود و عمق درخت log n است.
:::

::: only handout
توضیح تکمیلی که فقط در نسخه‌ی جزوه چاپ می‌شود (`--mode handout`).
:::
````

</div>

<div dir="rtl">

</details>

### ریاضی (LaTeX → OMML بومی و MathML)

- پشتیبانی از فرمول‌های درون‌خطی (`$...$`) و نمایشی (`$$...$$`) با `remark-math@6.0.0` و `temml@0.14.1` ([ADR-0003](docs/adr/0003-math-rendering-strategy.md)).
- **PPTX:** فرمول‌های بومی و قابل ویرایش OMML (`<mc:AlternateContent>` + `<a14:m>`) — **فرمول درون‌خطی همیشه OMML است و هرگز به SVG/PNG تبدیل نمی‌شود**. از `\text{...}` فارسی و فرمول درون سلول جدول پشتیبانی می‌کند. دستورهای پشتیبانی‌نشده خطای ساخت‌یافته‌ی `NEG-MATH-001` با شماره خط و ستون می‌دهند.
- **HTML و PDF:** MathML بومی و آفلاین از طریق `temml` (`trust: false` و صفر درخواست فونت).
- **محافظ قیمت دلاری:** قواعد Pandoc-style باعث می‌شوند متن‌هایی مثل `$5 تا $10` یا `\$100` متن عادی باقی بمانند.

</div>

<div dir="ltr">

```markdown
فرمول نمایشی: $$T(n) = 2T\left(\frac{n}{2}\right) + O(n)$$

متن فارسی داخل فرمول: $\text{اگر } n > 1$ — قیمت ساده: $5 تا $10.
```

</div>

<div dir="rtl">

### نمودار و دیاگرام

- **دیاگرام‌های بومی Mermaid ([ADR-0005](docs/adr/0005-mermaid-rendering-strategy.md)):** بسته‌های ماژولار `@mermaid-js/*` v13 بدون وابستگی به DOM از **`flowchart`** و **`sequenceDiagram`** در `::: mermaid`، `::: diagram` و ```` ```mermaid ```` پشتیبانی می‌کنند. در PPTX شکل‌های بومی قابل ویرایش با اتصال‌دهنده‌های چسبیده (`<p:cxnSp>`) و در HTML/PDF SVG آفلاین تولید می‌شود. انواع پشتیبانی‌نشده (از جمله `stateDiagram`) خطای `NEG-DIAG-001` می‌دهند.
- **نمودارهای CSV (`::: chart`):** پارسر بدون وابستگی RFC 4180 با پشتیبانی از `bar`، `line` و `pie` (ارقام فارسی یا لاتین). در PPTX نمودار بومی `<c:chartSpace>` همراه با **فایل `.xlsx` داخلی** ساخته می‌شود تا **Edit Data** در Excel باز شود؛ در HTML/PDF SVG هم‌شکل و آفلاین تولید می‌شود.

<details>
<summary><strong>مثال: فلوچارت Mermaid و نمودار میله‌ای CSV</strong></summary>

</div>

<div dir="ltr">

```markdown
::: mermaid
flowchart TD
  Start["شروع"] --> Check{"آیا داده در Cache است؟"}
  Check -->|"بله"| Hit["Hit"]
  Check -->|"خیر"| Miss["Miss"]
:::

::: chart
type: bar
title: تأخیر حافظه‌ی نهان
data: ./assets/cache-latency.csv
x: Level
y: Latency, Bandwidth
:::
```

</div>

<div dir="rtl">

</details>

### الگوریتم و حافظه

تصویرسازهای آموزشی قطعی و بدون اجرای هیچ کدی داخل اسلاید؛ در PPTX با شکل‌ها و اتصال‌دهنده‌های قابل ویرایش و در HTML/PDF با SVG هم‌مختصات تولید می‌شوند:

- **`::: memory`:** نمایش پشته (Stack)، هیپ (Heap)، خانه‌های آرایه، هایلایت، آینه‌سازی RTL (پشته در راست، هیپ در چپ) و فلش‌های اشاره‌گر چسبیده (`ptr:<heapId>`). اشاره‌گرهای نامعتبر خطای `NEG-MEMORY-001` می‌دهند.
- **`::: algorithm mergesort`:** تولید خودکار مراحل تقسیم و ادغام (`input: [...]`، ۲ تا ۱۲ عدد، حداکثر ۲۴ گام).
- **`::: algorithm bfs`:** گره‌ها، یال‌های جهت‌دار بریده‌شده روی محیط دایره، رنگ‌های بازدید/فعال و صف FIFO (`start:` و `edges:`، ۲ تا ۱۲ گره).

<details>
<summary><strong>مثال: <code>::: memory</code>، <code>mergesort</code> و <code>bfs</code></strong></summary>

</div>

<div dir="ltr">

```markdown
::: memory
title: چیدمان آرایه‌ی پویا در حافظه (Stack ↔ Heap)
stack:
  - n = 5
  - arr = ptr:heap_arr
heap:
  - id: heap_arr
    label: int[5]
    cells: [10, 27, 38, 42, 82]
    highlight: [3]
:::

::: algorithm mergesort
input: [38, 27, 43, 10]
:::

::: algorithm bfs
start: S
edges:
  - S -> A, B
  - A -> C, D
  - B -> D, E
:::
```

</div>

<div dir="rtl">

</details>

### QR و ارجاع دانشگاهی (BibTeX)

- **کد QR برداری آفلاین (`::: qr`):** مبتنی بر `lean-qr@2.7.4` (MIT، صفر وابستگی، سازگار با مرورگر). در PPTX یک مسیر برداری یکپارچه‌ی `<a:custGeom>` همراه با حاشیه‌ی امن و عنوان و در HTML/PDF تگ `<svg>` می‌سازد. طرح‌های ناامن مثل `javascript:` و `data:` با `NEG-QR-001` مسدود می‌شوند.
- **ارجاع BibTeX:** پارسر بدون وابستگی `.bib` با `bibliography: ./refs.bib`، `citationStyle: ieee | apa`، استناد درون‌خطی `[@key]` و `[@k2; @k1]` (مرتب‌سازی‌شده با جداکننده‌ی فارسی `[۱، ۲]`)، تکمیل خودکار کلیدهای `@` در LSP و ساخت خودکار اسلاید `مراجع` / `References` با لینک داخلی.

</div>

<div dir="ltr">

```markdown
بر اساس [@cormen2022; @hennessy2019]، سلسله‌مراتب حافظه نقش تعیین‌کننده‌ای در کارایی دارد.

::: qr
url: https://github.com/ali-amirabadi/Negar
label: مخزن پروژه‌ی نگار روی GitHub
ecc: M
:::
```

</div>

<div dir="rtl">

### قالب‌ها و تم‌های سفارشی

- **تم‌های داخلی:** `negar-light` (پس‌زمینه‌ی کاغذی `#FAF7F2` و جوهر `#1E1B4B`) و `negar-dark` (پس‌زمینه‌ی شب `#0F0E1A`).
- **تم سفارشی مبتنی بر داده:** فایل‌های نسبی `.yaml`، `.yml` یا `.json` (`theme: ./my-theme.yaml`) با قابلیت ارث‌بری `extends: negar-light | negar-dark`، اعتبارسنجی سخت‌گیرانه‌ی Zod (`NEG-THEME-001`)، محدودیت امن به ریشه‌ی پروژه، جلوگیری از prototype pollution و بررسی کنتراست WCAG AA (`NEG-THEME-003`).
- **۵ قالب آماده** (`negar new --list`): `default`، `lecture`، `thesis-defense`، `paper-presentation` و `lab-report` (با جای‌نگهدارهای خنثی و بدون لوگوی دارای کپی‌رایت).

### خروجی‌ها

| فرمت | قابلیت‌های کلیدی |
|---|---|
| **PPTX** | OOXML قابل ویرایش (`fflate`)، قطعه‌های BiDi مطابق ADR-0002، Slide Master `slideLayout2.xml`، شماره‌ی اسلاید بومی `<a:fld type="slidenum">`، ریاضی OMML بومی، کد Shiki و کامنت روش ۳، اتصال‌دهنده‌های چسبیده‌ی Mermaid/Memory، نمودار با `.xlsx` داخلی، QR برداری، انیمیشن و `p159:morph` و لینک داخلی TOC |
| **HTML** | تک‌فایل HTML5 صددرصد آفلاین (تصاویر base64 `image/*` و صفر درخواست خارجی)، isolateهای `LRI`/`RLI`+`PDI`، MathML با `temml`، SVG درون‌خطی، ناوبری RTL (`ArrowLeft` = بعدی در RTL، `N` یادداشت‌ها، `F` تمام‌صفحه)، Morph با FLIP و زمان‌بندی هم‌تراز با PPTX |
| **PDF** | PDF برداری کاملاً آفلاین با Playwright Chromium یا fallback خودکار به Edge/Chrome/Chromium سیستم (مسدودسازی URLهای خارجی با `NEG-PDF-002`)؛ پرچم `--pdf-steps` برای هر گام انیمیشن یک صفحه‌ی جدا می‌سازد و لینک‌های داخلی TOC حفظ می‌شوند |

### افزونه‌ی VS Code (`negar-vscode` نسخه‌ی `0.11.2`)

فایل `.vsix` از [GitHub Releases](https://github.com/ali-amirabadi/Negar/releases) قابل دریافت است (**هنوز روی VS Code Marketplace یا Open VSX منتشر نشده**):

- **پیش‌نمایش زنده‌ی آفلاین:** Webview با CSP سخت‌گیرانه (`default-src 'none'`)، مقیاس‌بندی خودکار، شمارنده‌ی فارسی اسلاید، رنگ‌آمیزی Shiki، همگام‌سازی مکان‌نما، کلیک روی فهرست مطالب و منوی `Export ▾`.
- **سرور زبان (`@negar/lsp`):** خطایابی زنده (`NEG-PARSE-*`، `NEG-LAYOUT-*`، `NEG-MATH-001`، `NEG-LINT-001/002`، `NEG-THEME-*`، `NEG-CHART-*`، `NEG-BIB-*` و...)، تکمیل خودکار (frontmatter، `{{vars}}`، `{attrs}`، directiveها، `@include` امن و کلیدهای `.bib`) و quick fix دقیق (اصلاح `ي`/`ك`، نیم‌فاصله و غلط املایی ویژگی‌ها).
- **دستورها و منوی راست‌کلیک `Negar`:** `Open Live Preview`، `Export to PowerPoint`، `Export to HTML`، `Export to PDF`، `Export Handout PDF`، `Fix Arabic Yeh/Kaf Characters`، `New Deck from Template` و `Run Deck Doctor`.
- در نصب مستقل `.vsix`، خروجی PDF بدون Playwright از Edge/Chrome/Chromium نصب‌شده روی سیستم استفاده می‌کند.

### دستورهای CLI

اجرا پس از بیلد با `node packages/cli/dist/cli.js <command>`:

| دستور | پرچم‌ها و توضیح |
|---|---|
| `build <input>` | خروجی با `--to pptx,html,pdf` (پیش‌فرض `pptx,html`)، `-o/--out <dir>`، `-t/--theme <id\|path>`، `--mode slide\|handout`، `--pdf-steps`، `--no-highlight` و `--plugin <path>` (قابل تکرار) |
| `watch <input>` | پایش پوشه‌ی فایل ورودی (غیربازگشتی) و بیلد دوباره هنگام ذخیره‌ی فایل‌های `.md` (همراه با همان پرچم‌های بیلد؛ `--plugin` در پارسر پذیرفته می‌شود اما در بیلد مجدد هنوز پاس داده نمی‌شود) |
| `lint <input>` | بررسی سینتکس، سرریز، `ي`/`ك` عربی (`NEG-LINT-001`) و نیم‌فاصله (`NEG-LINT-002`)؛ پرچم `--fix` فقط در نثر فارسی اصلاح انجام می‌دهد (نه کد، ریاضی، frontmatter و URL)؛ `-t/--theme <id>` |
| `new [dir]` | ساخت ارائه‌ی آماده با `--template default\|lecture\|thesis-defense\|paper-presentation\|lab-report`؛ `--list` فهرست قالب‌ها را نشان می‌دهد |
| `verify <pptx>` | اجرای `validateOoxmlBuffer` و (در ویندوز) باز کردن کپی موقت به‌صورت فقط-خواندنی در PowerPoint COM برای صدور PNG اسلایدها (`-o/--out <dir>`، `--timeout <ms>`، `--width <px>`، `--no-com`، `--force-com`، `--json`)؛ `animations` و `editability` را همیشه `unverified` اعلام می‌کند |
| `doctor <input>` | ممیزی فقط-خواندنی `Deck IR` (`NEG-DOCTOR-001..005`: سرریز/شلوغی، کنتراست WCAG AA، متن جایگزین تصویر، ترتیب خواندن RTL/LTR و تخمین زمان ارائه) با `-t/--theme`، `--mode slide\|handout` و `--json` |

### Plugin API ([ADR-0004](docs/adr/0004-plugin-api-strategy.md))

- **فعال‌سازی فقط به‌صورت صریح:** فیلد `plugins:` داخل frontmatter همیشه نادیده گرفته می‌شود و هشدار `NEG-PLUGIN-001` می‌دهد؛ هیچ فایل Markdown نمی‌تواند کدی را بارگذاری یا اجرا کند.
- **اجرا در CLI:** `node packages/cli/dist/cli.js build slides.md --plugin ./examples/plugins/badge-plugin.mjs`
- قرارداد `NegarPlugin` سازگار با مرورگر است، فقط عناصر استاندارد `Deck IR` برمی‌گرداند (پس خودکار در PPTX، HTML و PDF کار می‌کند)، دسترسی فایل از طریق `ctx.readDeckFile(relPath)` به ریشه‌ی پروژه محدود است (`<= 1 MB`) و خطاهای ساخت‌یافته‌ی `NEG-PLUGIN-001..004` تولید می‌کند.
- **هشدار اعتماد:** افزونه‌های محلی جاوااسکریپتی با پرچم `--plugin` با سطح دسترسی سیستم‌عامل کاربر اجرا می‌شوند تا در آینده sandbox مبتنی بر WASM اضافه شود. تنظیم بی‌اثر `negar.trustedPlugins` در VS Code برای `v1.0` حذف شده و به فاز ۴ (با `scope: "machine"` و تأیید SHA256) موکول شده است.

### Agent Skill (`skills/negar-slides/`)

یک مهارت استاندارد بر پایه‌ی فرمت باز Agent Skills تا دستیارهای کدنویسی به‌جای حدس زدن سینتکس، ارائه‌های معتبر، آفلاین و دسترس‌پذیر بسازند:

- [`skills/negar-slides/SKILL.md`](skills/negar-slides/SKILL.md) — جریان کار و قواعد امنیتی سخت‌گیرانه (ممنوعیت `plugins:`، URL خارجی و `../`).
- [`skills/negar-slides/references/syntax.md`](skills/negar-slides/references/syntax.md) و [`design-rules.md`](skills/negar-slides/references/design-rules.md).
- [`skills/negar-slides/scripts/validate-deck.mjs`](skills/negar-slides/scripts/validate-deck.mjs) — اجرای `negar build` و `negar doctor --json` (نیازمند اجرای قبلی `pnpm build`).
- سه نمونه‌ی تست‌شده در CI داخل [`skills/negar-slides/examples/`](skills/negar-slides/examples/) و تست‌های محافظ در [`tests/agent-skill.test.ts`](tests/agent-skill.test.ts).

---

## نصب و شروع سریع

> فعلاً **هیچ** بسته‌ای روی npm، VS Code Marketplace یا Open VSX منتشر نشده است. نصب فقط از طریق [GitHub Releases](https://github.com/ali-amirabadi/Negar/releases) یا بیلد از سورس انجام می‌شود.

### روش اول: نصب افزونه‌ی VS Code از GitHub Release

۱. فایل‌های **`negar-0.11.2.vsix`** و **`negar-0.11.2.vsix.sha256`** را از [پیش‌انتشار `v1.0.0-rc.1`](https://github.com/ali-amirabadi/Negar/releases/tag/v1.0.0-rc.1) دانلود کنید.

۲. پیش از نصب، مقدار SHA256 فایل را تطبیق دهید:

**Windows PowerShell:**

</div>

<div dir="ltr">

```powershell
Get-FileHash .\negar-0.11.2.vsix -Algorithm SHA256
Get-Content .\negar-0.11.2.vsix.sha256
```

</div>

<div dir="rtl">

**Linux / macOS:**

</div>

<div dir="ltr">

```bash
sha256sum -c negar-0.11.2.vsix.sha256
```

</div>

<div dir="rtl">

۳. افزونه را در VS Code نصب کنید:

</div>

<div dir="ltr">

```bash
code --install-extension negar-0.11.2.vsix
```

</div>

<div dir="rtl">

۴. هر فایل `.md` را باز کنید و روی آیکون پیش‌نمایش نگار در نوار بالای ویرایشگر بزنید (یا دستور **Negar: Open Live Preview** را از Command Palette اجرا کنید). خروجی PDF در نبود Playwright به‌طور خودکار از Edge/Chrome/Chromium سیستم استفاده می‌کند.

### روش دوم: نصب و بیلد از سورس

**پیش‌نیازها:** Node.js نسخه‌ی `>= 24.0.0`، pnpm نسخه‌ی `>= 10.0.0` (مخزن `pnpm@12.31.0` را مشخص کرده) و Git. برای خروجی PDF، وجود Playwright Chromium یا یکی از مرورگرهای Edge/Chrome/Chromium سیستم لازم است.

**Windows PowerShell:**

</div>

<div dir="ltr">

```powershell
git clone https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
node packages/cli/dist/cli.js new --list
node packages/cli/dist/cli.js build "examples\ce-stage3-morph-memory-algo-sample.md" --to pptx,html,pdf --out "out\demo"
```

</div>

<div dir="rtl">

**Linux / macOS:**

</div>

<div dir="ltr">

```bash
git clone https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm install --frozen-lockfile
pnpm build
node packages/cli/dist/cli.js new --list
node packages/cli/dist/cli.js build examples/ce-stage3-morph-memory-algo-sample.md --to pptx,html,pdf --out out/demo
```

</div>

<div dir="rtl">

**دستورهای پرکاربرد:**

</div>

<div dir="ltr">

```bash
node packages/cli/dist/cli.js new my-defense --template thesis-defense
node packages/cli/dist/cli.js lint my-defense/slides.md
node packages/cli/dist/cli.js lint my-defense/slides.md --fix
node packages/cli/dist/cli.js build my-defense/slides.md --to pdf --pdf-steps --out out/steps
node packages/cli/dist/cli.js build my-defense/slides.md --mode handout --to pdf --out out/handout
node packages/cli/dist/cli.js doctor examples/ce-stage3-morph-memory-algo-sample.md
node packages/cli/dist/cli.js verify out/demo/ce-stage3-morph-memory-algo-sample.pptx --no-com
node packages/cli/dist/cli.js build my-defense/slides.md --plugin examples/plugins/badge-plugin.mjs --to pptx,html --out out/plugin-demo
```

</div>

<div dir="rtl">

> **نکته‌ی ویندوز:** مسیرهای دارای فاصله یا حروف فارسی را داخل گیومه قرار دهید. در Markdown نیز مسیر تصاویر محلی دارای فاصله را داخل `<...>` بگذارید: `![نمودار](<./تصاویر من/fig 1.png>)`.

### بررسی‌های محلی و سایت مستندات آفلاین

</div>

<div dir="ltr">

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
pnpm test:e2e
pnpm check:licenses
pnpm site:build
```

</div>

<div dir="rtl">

---

## معماری بسته‌ها

تمام خروجی‌ها فقط از **`Deck IR`** واحد تولید می‌شوند. بسته‌های سازگار با مرورگر (`core`، `bidi`، `themes`، `pptx` و `html`) هیچ `import` مستقیمی از `node:` ندارند و دسترسی فایل به آن‌ها تزریق می‌شود.

</div>

<div dir="ltr">

```mermaid
flowchart LR
  md["Markdown (.md)"] --> core["@negar/core (IR, Parser, Layout, Doctor, Plugin Contract)"]
  core --> bidi["@negar/bidi (BiDi Runs, Isolates, Normalization, Jalali)"]
  core --> themes["@negar/themes (Built-in Themes, Templates, UI Tokens)"]
  bidi --> pptx["@negar/pptx (OOXML, OMML, Shiki, Charts, Mermaid, QR)"]
  core --> pptx
  bidi --> html["@negar/html (Offline Single-file HTML, MathML, SVG)"]
  core --> html
  core --> cli["@negar/cli (CLI, PDF, Verify, Sandbox, Plugin Loader)"]
  bidi --> cli
  themes --> cli
  pptx --> cli
  html --> cli
  core --> lsp["@negar/lsp (Diagnostics, Completions, Quick Fixes)"]
  bidi --> lsp
  themes --> lsp
  pptx --> lsp
  cli --> lsp
  cli --> vscode["negar-vscode (VS Code Extension 0.11.2)"]
  lsp --> vscode
  html --> vscode
  pptx --> vscode
  bidi --> vscode
  themes --> vscode
  core --> vscode
```

</div>

<div dir="rtl">

مستندات تمام ماژول‌ها در [`docs/modules/`](docs/modules/) و تصمیم‌های معماری در [ADR-0001](docs/adr/0001-pptx-generation-strategy.md)، [ADR-0002](docs/adr/0002-pptx-bidi-strategy.md)، [ADR-0003](docs/adr/0003-math-rendering-strategy.md)، [ADR-0004](docs/adr/0004-plugin-api-strategy.md) و [ADR-0005](docs/adr/0005-mermaid-rendering-strategy.md) قرار دارد.

---

## محدودیت‌ها و موارد تأییدنشده

### تأییدشده توسط مالک مخزن (`v1.0.0-rc.1`)
- نرمی گذار Morph در PowerPoint دسکتاپ
- پخش مراحل کلیکی `mergesort` و `bfs`
- حرکت درست فلش `Memory` همراه با جعبه‌ی خود
- نمایش صحیح `--plugin` بدون بک‌تیک داخل متن فارسی
- نصب افزونه‌ی `negar-0.11.2.vsix` در VS Code
- سایت آفلاین معرفی و مستندات (`out/site/`)

### همچنان تأییدنشده
- پخش مراحل کلیکی **گام‌های کد/`callout`** و نمایش پاسخ **`::: quiz`** در PowerPoint دسکتاپ
- **ویرایش‌پذیری کامل** همه‌ی شکل‌های تولیدشده در PowerPoint دسکتاپ
- **تعبیه‌ی فونت در PPTX** (`spike-font-embed.pptx`) روی سیستمی که `Vazirmatn` به‌صورت محلی نصب نشده باشد (تا زمان تأیید تعبیه‌ی `JetBrains Mono`، کد در PPTX با `Courier New` با نسبت `0.6001` تولید می‌شود)
- **دروازه‌های پذیرش کاربر** در [`docs/SPEC.md`](docs/SPEC.md): فاز ۲ («۱۰ کاربر واقعی») و فاز ۳ («اولین ارائه در ۱۵ دقیقه») هنوز انجام نشده‌اند

### محدودیت‌های شناخته‌شده
- **نوار پیشرفت ایستا:** برخلاف `{{slide}}` (که فیلد بومی `<a:fld type="slidenum">` است)، `ProgressBarFill` در زمان کامپایل محاسبه می‌شود و پس از جابه‌جایی دستی اسلایدها در PowerPoint نیاز به بیلد مجدد از Markdown دارد.
- **لوگو و پس‌زمینه‌ی `full-bleed` با SVG:** در HTML/PDF/پیش‌نمایش کار می‌کنند اما PowerPoint به PNG/JPEG محلی نیاز دارد (`NEG-ASSET-002`).
- **نمودار `stateDiagram` در Mermaid:** فعلاً به تعویق افتاده است (در `v1.0.0-rc.1` فقط `flowchart` و `sequenceDiagram` پشتیبانی می‌شوند).
- **پایش غیربازگشتی `watch` و تک‌فایل بودن LSP:** `negar watch` فقط پوشه‌ی اصلی را پایش می‌کند و هنوز پرچم `--plugin` را هنگام بیلد مجدد پاس نمی‌دهد.
- **مدل اعتماد افزونه‌ها:** افزونه‌های محلی جاوااسکریپت با `--plugin` با دسترسی سیستم‌عامل کاربر اجرا می‌شوند و فعال‌سازی افزونه در VS Code به فاز ۴ موکول شده است.

---

## نقشه‌ی راه (Roadmap)

موارد زیر **برنامه‌ریزی شده‌اند و هنوز ساخته نشده‌اند**:

| فاز | هدف | دامنه‌ی برنامه‌ریزی‌شده |
|---|---|---|
| فاز ۴ | `v1.5` | ویرایشگر وب و PWA (`02-editor`)، گالری تصویری قالب‌ها (`04-templates`)، نمای سخنران (`03-presenter`)، ویرایشگر موبایل و کنترل از راه دور (`06-mobile`، پس از ADR امنیتی)، سرور MCP، بازگرداندن `negar.trustedPlugins` در VS Code با `scope: "machine"` و تأیید SHA256 |
| فاز ۵ | `v2.0` | اپلیکیشن دسکتاپ (Tauri)، پلاگین JetBrains، اپ موبایل، خروجی ویدیوی MP4/GIF اسلایدها، ایمپورت PPTX، sandbox مبتنی بر WASM برای افزونه‌ها، `stateDiagram` در Mermaid، فروشگاه تم و افزونه‌های جامعه |
| انتشار عمومی | منوط به تأیید | بررسی نهایی نام بسته/برند، انتشار در npm، VS Code Marketplace و Open VSX و deploy سایت مستندات |

مراحل تکمیل‌شده: فاز ۰ (آزمایش‌های امکان‌سنجی و ADR-0001/0002)، فاز ۱ (`v0.1.0`)، فاز ۲ (`v0.2.0`) و فاز ۳ (پیش‌انتشار `v1.0.0-rc.1` — جزئیات در [`CHANGELOG.md`](CHANGELOG.md)).

---

## مشارکت و امنیت

- پیش از باز کردن Pull Request، فایل‌های [`CONTRIBUTING.md`](CONTRIBUTING.md)، [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) و [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) را بخوانید.
- گزارش آسیب‌پذیری‌های امنیتی را به‌صورت خصوصی طبق [`SECURITY.md`](SECURITY.md) ارسال کنید.
- تمام ۱۴ ارائه‌ی نمونه را در [`examples/README.md`](examples/README.md) ببینید.
- هویت بصری و توکن‌های طراحی: [`BRAND.md`](BRAND.md) و [`docs/design/UI_SPEC.md`](docs/design/UI_SPEC.md).

---

## مجوز

[MIT](LICENSE) © 2026 Ali Amirabadizadeh. فونت‌های همراه (`Vazirmatn`، `Sora` و `JetBrains Mono`) و وابستگی‌ها با مجوزهای مستقل (SIL OFL 1.1 / MIT / Apache-2.0 / ISC) ارائه می‌شوند و توسط [`scripts/check-licenses.ts`](scripts/check-licenses.ts) در CI بررسی می‌شوند.

</div>
