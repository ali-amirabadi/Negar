---
title: معماری کامپیوتر — واحد ارسال مستقیم (Forwarding Unit)
subtitle: ارائهٔ نمونهٔ مرحلهٔ ۱ فاز ۳ (گام‌های کد، کد از فایل، آزمون و حالت جزوه)
author: گروه مهندسی کامپیوتر
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "معماری کامپیوتر | Forwarding & Hazards"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
logo: ./assets/mock-logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

{{subtitle}}

::: only slide
نسخهٔ ارائهٔ کلاسی — جزئیات تشریحی در نسخهٔ `handout` موجود است.
:::

::: only handout
**یادداشت جزوه:** این فایل از همان منبع Markdown با `--mode handout` تولید شده و نکات تشریحی بیشتری برای مطالعهٔ دانشجو دارد.
:::

---

## فهرست مطالب {layout=toc}

---

## پیاده‌سازی تشخیص Forwarding (بارگذاری‌شده از فایل)

```c {src="./assets/pipeline-hazard.c" lines=10-18 steps="1-3|5-7" callout="1: اولویت اول با خروجی تازهٔ EX/MEM است|5: در صورت نبود تطابق، از MEM/WB ارسال می‌شود"}
```

---

## مقایسهٔ هزینهٔ مخاطره با معادلهٔ CPI

$$CPI_{\text{actual}} = CPI_{\text{ideal}} + f_{\text{load-use}} \cdot 1 + f_{\text{branch}} \cdot p_{\text{miss}}$$

- بدون `Forwarding`، نرخ توقف داده به شکل چشمگیری افزایش می‌یابد {anim=fade-up click}
- حتی با `Forwarding` کامل، الگوی `lw → use` همچنان **۱ حباب** لازم دارد {anim=fade-up click}

::: only slide
پرسش سریع در اسلاید بعدی!
:::

::: only handout
اولویت‌بندی `EX/MEM` بر `MEM/WB` ضروری است؛ زیرا مقدار جدیدتر در `EX/MEM` قرار دارد. مثال عددی: اگر ۲۰٪ دستورها `lw` باشند و نیمی بلافاصله مصرف شوند، آنگاه $f_{\text{load-use}} = 0.10$ و `CPI` حدود `0.1` افزایش می‌یابد.
:::

---

## آزمون مفهومی خط لوله

::: quiz
question: در واحد Forwarding، چرا بررسی EX/MEM باید پیش از MEM/WB انجام شود؟
- الف) چون EX/MEM همیشه مقدار جدیدتر ثبات مقصد را دارد
- ب) چون MEM/WB به ALU متصل نیست
- ج) چون ثبات صفر در EX/MEM نگهداری نمی‌شود
answer: الف
explanation: در صورت وجود دو نوشتن متوالی روی یک ثبات، دستور جوان‌تر در مرحلهٔ EX/MEM قرار دارد و باید مقدار آن ارسال شود.
:::
