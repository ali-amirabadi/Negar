---
title: سلسله‌مراتب حافظه و تحلیل عملکرد
subtitle: نمونه‌ی مرحله‌ی ۲ فاز ۳ — نمودار بومی CSV و ارجاعات BibTeX
author: گروه مهندسی کامپیوتر
date: jalali
lang: fa
digits: persian
theme: negar-light
header: معماری کامپیوتر | Memory Hierarchy
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
progressBar: true
bibliography: ./assets/ce-refs.bib
citationStyle: ieee
transition: fade
---

# سلسله‌مراتب حافظه و تحلیل عملکرد

مقایسه‌ی تجربی تأخیر و پهنای باند با نمودارهای بومی PowerPoint و ارجاعات علمی BibTeX

---

## مقایسه‌ی تأخیر و پهنای باند (Bar Chart)

با توجه به شکاف سرعت پردازنده و حافظه‌ی اصلی [@wulf1995]، استفاده از حافظه‌ی نهان چندسطحی ضروری است [@patterson2020].

::: chart
type: bar
title: تأخیر (سیکل) و پهنای باند (GB/s) در سلسله‌مراتب حافظه
data: ./assets/cache-latency.csv
x: سطح حافظه
y: تأخیر (سیکل), پهنای باند (GB/s)
:::

---

## روند افزایش تأخیر (Line Chart)

مطابق قانون آمدال [@amdahl1967]، زمان دسترسی به حافظه می‌تواند گلوگاه اصلی افزایش سرعت کل سیستم باشد.

::: chart
type: line
title: رشد غیرخطی تأخیر از L1 تا RAM
data: ./assets/cache-latency.csv
x: سطح حافظه
y: تأخیر (سیکل)
:::

---

## سهم تأخیر نسبی (Pie Chart)

در صورت رخداد Cache Miss، بیشترین سهم زمان انتظار متعلق به حافظه‌ی اصلی است [@patterson2020; @wulf1995].

::: chart
type: pie
title: سهم تأخیر هر سطح در مجموع دسترسی‌ها
data: ./assets/cache-latency.csv
x: سطح حافظه
y: تأخیر (سیکل)
:::
