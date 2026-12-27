---
title: مرتب‌سازی ادغامی (Merge Sort)
author: درس ساختمان داده و الگوریتم‌ها
lang: fa
digits: persian
theme: negar-light
transition: fade
aspectRatio: "16:9"
---

# مرتب‌سازی ادغامی (Merge Sort) {.title-slide}

ساختمان داده و الگوریتم‌ها — ارائه‌ی نمونه‌ی فارسی‌اول نگار

::: notes
خوش‌آمدگویی و معرفی هدف جلسه: تحلیل الگوریتم تقسیم‌وحل مرتب‌سازی ادغامی.
:::

---

## ایده‌ی اصلی: تقسیم و حل {transition=push-left}

::: columns 55/45
- آرایه را به دو نیمه‌ی مساوی تقسیم می‌کنیم {anim=fade-up click duration=0.5s}
- هر نیمه را به‌صورت بازگشتی مرتب می‌کنیم {anim=fade with delay=0.2s duration=0.5s}
- دو نیمه‌ی مرتب را در زمان `O(n)` ادغام می‌کنیم {anim=fly-left after=0.3s duration=0.5s}
- مناسب برای داده‌های حجیم و پیاده‌سازی پایدار (Stable) {anim=appear click}
+++
| معیار | مقدار |
|---|---|
| بدترین زمان | O(n log n) |
| میانگین زمان | O(n log n) |
| بهترین زمان | O(n log n) |
| حافظه‌ی کمکی | O(n) |
:::

::: notes
تأکید شود که در C++ ساختار std::vector<int> یا آرایه‌ی کمکی برای مرحله‌ی merge نیاز است.
:::

---

## پیاده‌سازی در Java {transition=wipe-right}

```java {anim=fade-up click duration=0.6s highlight="2,6"}
void mergeSort(int[] a, int lo, int hi) {
	if (lo >= hi) return; // حالت پایه
	int mid = (lo + hi) / 2; // محاسبه‌ی میانه
	mergeSort(a, lo, mid); // مرتب‌سازی نیمه‌ی چپ
	mergeSort(a, mid + 1, hi); // مرتب‌سازی نیمه‌ی راست
	merge(a, lo, mid, hi); // ادغام دو نیمه‌ی مرتب
}
```

::: notes
توضیح دهید که جعبه‌ی کد و تمام کامنت‌های فارسی آن با هم در یک گروه واحد انیمیشن می‌گیرند.
:::

---

## جمع‌بندی و تمرین

- رابطه‌ی بازگشتی: `T(n) = 2T(n/2) + O(n)`
- ساختارهای نمونه مثل `std::vector<int>` و مقایسه با Quick Sort در حالت بدترین
- تمرین: پیاده‌سازی نسخه‌ی غیربازگشتی (Bottom-Up) و تحلیل مصرف حافظه
