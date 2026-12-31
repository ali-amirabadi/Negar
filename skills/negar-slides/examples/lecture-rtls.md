---
title: مرتب‌سازی ادغامی
subtitle: نمونه خروجی برای درس طراحی الگوریتم
author: نگار
date: ۱۴۰۵
lang: fa
dir: rtl
digits: persian
theme: negar-light
aspectRatio: 16:9
progressBar: true
---

# مرتب‌سازی ادغامی

تحلیل روش تقسیم و حل با انیمیشن کلیک‌به‌کلیک

---

## ایده اصلی

- آرایه را نصف می‌کنیم {anim=fade click}
- هر نیمه را بازگشتی مرتب می‌کنیم {anim=fade click}
- دو نیمه‌ی مرتب را ادغام می‌کنیم {anim=fade click}

$$T(n) = 2T(n/2) + n$$

::: notes
این اسلاید رابطه‌ی بازگشتی Merge Sort را معرفی می‌کند.
:::

---

## شبیه‌سازی مرحله‌ای

::: algorithm mergesort
title: مرتب‌سازی ادغامی
input: [38, 27, 43, 3]
:::

---

## بررسی درک مطلب

::: quiz
question: پیچیدگی زمانی مرتب‌سازی ادغامی در بدترین حالت چیست؟
- الف) O(n)
- ب) O(n log n)
- ج) O(n^2)
answer: ب
explanation: تعداد سطوح درخت بازگشت برابر با log n است و در هر سطح هزینه ادغام O(n) است.
:::
