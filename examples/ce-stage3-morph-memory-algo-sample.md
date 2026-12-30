---
title: "ساختمان داده‌ها: حافظه، مرتب‌سازی ادغامی و پیمایش عرضی"
subtitle: "نمونه‌ی مرحله‌ی ۳ فاز ۳ نگار (Magic Move، Memory و Algorithm)"
author: "مهندسی کامپیوتر"
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "ساختمان داده‌ها و الگوریتم‌ها"
footer: "{{title}} | اسلاید {{slide}} از {{total}}"
progressBar: true
---

# ساختمان داده‌ها و الگوریتم‌ها

## از چیدمان حافظه تا الگوریتم‌های مرحله‌به‌مرحله

در این جلسه، انتقال **Magic Move**، دیاگرام بومی **Stack / Heap** و دو نمایش تعاملی **Merge Sort** و **BFS** را بررسی می‌کنیم.

---

# گام اول: ساختار حافظه {transition=morph morph=stage_title}

در زبان‌هایی مانند `C` و `C++`، متغیرهای محلی روی **پشته (Stack)** و آرایه‌های پویا روی **هیپ (Heap)** قرار می‌گیرند. {morph=stage_note}

---

## گام دوم: ارجاع از پشته به هیپ {transition=morph morph=stage_title}

نشانگر `ptr` روی پشته ذخیره می‌شود اما آدرس آرایه روی هیپ را نگه می‌دارد. {morph=stage_note}

::: memory
title: چیدمان آرایه‌ی پویا در حافظه (Stack ↔ Heap)
stack:
  - n = 5
  - key = 42
  - arr = ptr:heap_arr
heap:
  - id: heap_arr
    label: int[5] روی هیپ
    cells: [10, 27, 38, 42, 82]
    highlight: [3]
  - id: node_head
    label: سر لیست پیوندی
    cells: [14, "null"]
    highlight: [0]
:::

---

## مرتب‌سازی ادغامی (Merge Sort)

با هر کلیک (یا کلید `Space`)، مرحله‌ی بعدی تقسیم و ادغام نمایش داده می‌شود.

::: algorithm mergesort
title: ردیابی گام‌به‌گام مرتب‌سازی ادغامی
input: [38, 27, 43, 10]
:::

---

## پیمایش عرضی گراف (BFS)

در **BFS**، گره‌ها بر اساس فاصله از گره‌ی مبدأ `S` با صف `FIFO` بازدید می‌شوند.

::: algorithm bfs
title: پیمایش عرضی از گره‌ی S
start: S
edges:
  - S -> A, B
  - A -> C, D
  - B -> D, E
:::

---

## جمع‌بندی جلسه

- **Magic Move (`transition: morph`):** حرکت نرم المان‌های مشترک بین دو اسلاید با شناسه‌ی `morph=<id>`
- **دیاگرام حافظه (`::: memory`):** شکل‌های بومی قابل ویرایش در PowerPoint با اتصال‌دهنده‌های چسبیده به خانه‌ها
- **نمایش الگوریتم (`::: algorithm`):** تولید قطعی مراحل بدون اجرای کد داخل اسلاید
- همه‌ی خروجی‌ها (PPTX، HTML و PDF) به‌صورت کاملاً آفلاین از یک `Deck IR` واحد تولید می‌شوند
