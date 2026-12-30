---
title: معماری کامپیوتر — سلسله‌مراتب حافظه و خط لوله
subtitle: نمونه‌ی کامل مرحله‌ی ۲ فاز ۳ — Mermaid، نمودار xlsx، QR و BibTeX
author: گروه مهندسی کامپیوتر
date: jalali
lang: fa
digits: persian
theme: negar-light
header: معماری کامپیوتر | Memory & Pipeline
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
progressBar: true
bibliography: ./assets/ce-refs.bib
citationStyle: ieee
transition: fade
---

# معماری کامپیوتر

مرور کامل سلسله‌مراتب حافظه، خط لوله پردازش، تحلیل داده، ارجاع علمی و دسترسی سریع با QR

---

## تصمیم‌گیری در حافظه‌ی نهان (Flowchart TD)

در هر درخواست حافظه، ابتدا برچسب (Tag) بررسی می‌شود و بر اساس نتیجه‌ی Hit یا Miss مسیر اجرا انتخاب می‌گردد [@patterson2020; @wulf1995].

```mermaid
flowchart TD
    A["درخواست آدرس CPU"] --> B{"آیا داده در Cache است؟"}
    B -->|"بله Hit"| C("بازگرداندن داده L1")
    B -->|"خیر Miss"| D["واکشی از حافظه‌ی RAM"]
    C --> E(("ادامه‌ی اجرا"))
    D --> E
```

---

## خط لوله پردازش دستور (Flowchart RL)

نمودار زیر جریان راست‌به‌چپ خط لوله پنج‌مرحله‌ای پردازنده را نمایش می‌دهد [@amdahl1967]:

::: mermaid
flowchart RL
    subgraph Pipe["خط لوله پردازش (Pipeline)"]
        direction RL
        IF["واکشی (IF)"] --> ID["رمزگشایی (ID)"]
        ID --> EX["اجرا (EX)"]
    end
    EX --> MEM{"دسترسی حافظه؟"}
    MEM -->|"بله Hit"| WB["بازنویسی (WB)"]
    MEM -->|"خیر Miss"| ST["توقف (Stall)"]
    ST --> WB
:::

---

## توالی درخواست بین CPU و حافظه (Sequence)

تعامل پردازنده، حافظه‌ی نهان و حافظه‌ی اصلی هنگام پردازش یک درخواست:

::: mermaid
sequenceDiagram
    participant C as پردازنده CPU
    participant L1 as کش L1
    participant M as حافظه‌ی RAM
    C->>L1: خواندن آدرس 0x1000
    L1->>L1: بررسی Tag
    Note over L1,M: در صورت Miss
    L1->>M: درخواست بلوک
    M-->>L1: ارسال بلوک 64B
    L1-->>C: تحویل داده OK
:::

---

## تأخیر و پهنای باند (Bar Chart با Excel داخلی)

با توجه به شکاف سرعت پردازنده و حافظه‌ی اصلی [@wulf1995]، استفاده از حافظه‌ی نهان چندسطحی ضروری است [@patterson2020].

::: chart
type: bar
title: تأخیر (سیکل) و پهنای باند (GB/s) در سلسله‌مراتب حافظه
data: ./assets/cache-latency.csv
x: سطح حافظه
y: تأخیر (سیکل), پهنای باند (GB/s)
:::

---

## روند افزایش تأخیر (Line Chart با Excel داخلی)

مطابق قانون آمدال [@amdahl1967]، زمان دسترسی به حافظه می‌تواند گلوگاه اصلی افزایش سرعت کل سیستم باشد.

::: chart
type: line
title: رشد غیرخطی تأخیر از L1 تا RAM
data: ./assets/cache-latency.csv
x: سطح حافظه
y: تأخیر (سیکل)
:::

---

## سهم نسبی تأخیر (Pie Chart با Excel داخلی)

در صورت رخداد Cache Miss، بیشترین سهم انتظار متعلق به حافظه‌ی اصلی است [@wulf1995; @patterson2020].

::: chart
type: pie
title: سهم تأخیر هر سطح در مجموع دسترسی‌ها
data: ./assets/cache-latency.csv
x: سطح حافظه
y: تأخیر (سیکل)
:::

---

## دسترسی سریع به منابع درس (QR آفلاین)

برای دریافت فایل منبع Markdown و داده‌های آزمایشگاه، کد زیر را با دوربین گوشی اسکن کنید:

::: qr
url: https://github.com/ali-amirabadi/Negar
label: مخزن پروژه‌ی نگار روی GitHub
ecc: M
:::
