---
title: نمونه‌ی سرصفحه، پاصفحه، لوگو و نوار پیشرفت
author: تیم نگار
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "درس ساختمان داده و الگوریتم‌ها"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
logo: ./assets/mock-logo.png
progressBar: true
transition: fade
aspectRatio: "16:9"
---

# {{title}} {.title-slide}

سرصفحه، پاصفحه، لوگو و نوار پیشرفت در اسلاید عنوان به‌صورت پیش‌فرض خاموش‌اند.

---

## ۱. اسلاید محتوای معمولی (در Slide Master / Layout)

- در **PowerPoint → View → Slide Master → Content with Chrome** می‌توانید سرصفحه، پاصفحه، لوگو و شماره‌ی اسلاید را یک‌جا ویرایش کنید. {anim=fade-up click}
- شماره‌ی اسلاید در PowerPoint یک **فیلد بومی (`slidenum`)** است و با جابه‌جایی اسلایدها خودکار به‌روز می‌شود. {anim=fade-up click}
- نوار پیشرفت پایین صفحه در این اسلاید فارسی از **راست به چپ** پر می‌شود. {anim=appear click}

---

## ۲. اسلاید بدون سرصفحه و لوگو {header=false logo=false}

این اسلاید فقط پاصفحه و نوار پیشرفت دارد و از `header=false logo=false` استفاده می‌کند.

---

## ۳. اسلاید کاملاً بدون Chrome {chrome=false}

روی این اسلاید هیچ سرصفحه، پاصفحه، لوگو یا نوار پیشرفتی نمایش داده نمی‌شود تا تمام فضا در اختیار تصویر یا محتوای اصلی باشد.

---

## ۴. بررسی جهت چپ‌به‌راست نوار پیشرفت (LTR) {dir=ltr}

This slide explicitly sets `{dir=ltr}`, so the bottom progress bar fills from **left to right** while header/footer stay visible.

- Slide content never overlaps the reserved header or footer bands.
- Overflow detection accounts for the exact reduced available height.
