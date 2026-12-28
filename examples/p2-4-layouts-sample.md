---
title: نمونه‌ی چیدمان‌های تکمیلی و فهرست مطالب (P2-4)
author: تیم نگار
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "ساختمان داده و الگوریتم‌ها — P2-4"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
logo: ./assets/mock-logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

نمایش چیدمان‌های `comparison`، `full-bleed`، `quote`، `timeline` و `toc` با شکل‌ها و متن‌های بومی و قابل ویرایش.

---

## فهرست مطالب {layout=toc}

---

## ۱. مقایسه‌ی RTL (ستون اول در راست)

::: comparison 50/50
### مرتب‌سازی ادغامی (Merge Sort)
- بدترین زمان: $O(n \log n)$
- پایدار: بله
- حافظه‌ی کمکی: $O(n)$
+++
### مرتب‌سازی سریع (Quick Sort)
- بدترین زمان: $O(n^2)$
- درجا (In-place): بله
- حافظه‌ی کمکی: $O(\log n)$
:::

---

## 2. LTR Comparison (Column 1 on Left) {layout=comparison dir=ltr}

::: columns 50/50
### Merge Sort
- Worst-case time: $O(n \log n)$
- Stable: Yes
- Extra space: $O(n)$
+++
### Quick Sort
- Worst-case time: $O(n^2)$
- In-place: Yes
- Extra space: $O(\log n)$
:::

---

## ۳. تصویر تمام‌صفحه (Full-Bleed) {layout=full-bleed}

![پس‌زمینه‌ی هندسی نگار](./assets/mock-hero.png)

این متن روی یک لایه‌ی نیمه‌شفاف تیره قرار گرفته تا در برابر هر تصویری خوانا بماند و سرصفحه و پاصفحه به‌صورت پیش‌فرض خاموش‌اند.

---

## ۴. تصویر تمام‌صفحه با Chrome روشن {layout=full-bleed chrome=true}

![پس‌زمینه‌ی هندسی نگار](./assets/mock-hero.png)

در این اسلاید با `{chrome=true}` سرصفحه، پاصفحه، لوگو و نوار پیشرفت با رنگ روشن روی لایه‌ی تیره نمایش داده می‌شوند.

---

## ۵. نقل‌قول فارسی (Quote — RTL) {layout=quote}

> سادگی، اوج هوشمندی و پیچیدگی است؛ یک ارائه‌ی فنی خوب باید قبل از همه‌چیز خوانا و قابل ویرایش باشد.
>
> — الهام‌گرفته از لئوناردو داوینچی

---

## 6. Quote in LTR Mode {layout=quote dir=ltr}

> Simplicity is prerequisite for reliability.
>
> — Edsger W. Dijkstra

---

## ۷. خط زمانی فارسی (راست به چپ)

::: timeline
- ۱۹۴۵ | اختراع Merge Sort توسط جان فون نویمان {anim=fade-up click}
- ۱۹۵۹ | معرفی Shell Sort توسط دونالد شل {anim=fade-up click}
- ۱۹۶۱ | طراحی Quicksort توسط تونی هور {anim=fade-up click}
- ۲۰۰۲ | معرفی Timsort برای Python {anim=fade-up click}
:::

---

## 8. LTR Timeline (Left to Right) {layout=timeline dir=ltr}

- 1945 | Merge Sort invented by John von Neumann {anim=fade-up click}
- 1959 | Shell Sort published by Donald Shell {anim=fade-up click}
- 1961 | Quicksort introduced by Tony Hoare {anim=fade-up click}
- 2002 | Timsort designed for Python {anim=fade-up click}

---

## ۹. خط زمانی عمودی (۶ گام یا بیشتر)

::: timeline
- ۱۴۰۲ | تحلیل نیازهای اسلاید فارسی فنی
- ۱۴۰۳ | پیاده‌سازی موتور دوجهته‌ی `bidi`
- بهار ۱۴۰۴ | خروجی بومی PPTX با انیمیشن و OMML
- تابستان ۱۴۰۴ | خروجی HTML آفلاین و PDF برداری
- پاییز ۱۴۰۴ | سرور زبان `@negar/lsp` و افزونه‌ی VS Code
- زمستان ۱۴۰۵ | چیدمان‌های تکمیلی و فهرست مطالب لینک‌دار
:::
