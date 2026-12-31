---
title: ساختار داده و حافظه
subtitle: فلوچارت، چیدمان پشته و هیپ، و نسخه جزوه
author: نگار
date: ۱۴۰۵
lang: fa
dir: rtl
digits: persian
theme: negar-light
transition: morph
---

# مسیر اجرای تابع {morph=title_chip}

مقایسه دیدگاه اسلاید و جزوه چاپی

---

## روند بررسی ورودی {morph=title_chip}

::: mermaid
flowchart TD
  Start["شروع"] --> Valid{"ورودی معتبر؟"}
  Valid -->|"بله"| Exec["اجرای پردازش"]
  Valid -->|"خیر"| Err["نمایش خطا"]
:::

---

## چیدمان حافظه

::: memory
title: وضعیت پشته و هیپ هنگام فراخوانی
stack:
  - n = 4
  - ptr = ptr:arr
heap:
  - id: arr
    label: آرایه روی هیپ
    cells: [10, 20, 30, 40]
    highlight: [1, 2]
:::

::: only slide
نسخه‌ی خلاصه برای ارائه روی پرده.
:::

::: only handout
در جزوه چاپی، آدرس دقیق هر سلول برابر `base + i * sizeof(int)` است.
:::

::: notes
تفاوت نسخه اسلاید و جزوه را برای دانشجویان توضیح دهید.
:::
