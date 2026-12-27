---
title: آزمون انیمیشن‌ها و گذارها — توقف ۳
author: تیم نگار
lang: fa
digits: persian
theme: negar-light
transition: fade
aspectRatio: "16:9"
---

# آزمون انیمیشن‌ها و گذارها {.title-slide}

فایل نمونه‌ی توقف میانی ۳ — `click`، `with`، `after`، بولت‌ها و گروه کد/کامنت

---

## ۱. انیمیشن پاراگراف‌به‌پاراگراف بولت‌ها {transition=push-left}

- بولت ۱: Float In از پایین (با کلیک ۱، مدت ۰٫۶ ثانیه) {anim=fade-up click duration=0.6s}
- بولت ۲: Fade ساده (هم‌زمان با بولت ۱، با تأخیر ۰٫۲ ثانیه، مدت ۰٫۵ ثانیه) {anim=fade with delay=0.2s duration=0.5s}
- بولت ۳: Fly In به چپ (خودکار ۰٫۴ ثانیه بعد از پایان قبلی، مدت ۰٫۵ ثانیه) {anim=fly-left after=0.4s duration=0.5s}
- بولت ۴: Appear آنی (با کلیک ۲) {anim=appear click}

---

## ۲. حرکت هم‌زمان کد و کامنت در یک گروه {transition=wipe-right}

```java {anim=fade-up click duration=0.7s highlight="2"}
	int mid = (lo + hi) / 2; // محاسبه‌ی میانه
String msg = "سلام دنیا"; // توضیح فارسی بعد از رشته (O(1))
merge(a, lo, mid, hi); // ادغام نهایی
```

---

## ۳. آزمایش جداگانه‌ی with و after و duration {transition=split}

- گام الف: Fly In از چپ به راست (کلیک ۱، مدت ۰٫۸ ثانیه) {anim=fly-right click duration=0.8s}
- گام ب: Appear هم‌زمان با گام الف (با کلیک ۱) {anim=appear with}
- گام پ: Float In از بالا به پایین (خودکار ۰٫۵ ثانیه پس از پایان گام الف، مدت ۰٫۷ ثانیه) {anim=fade-down after=0.5s duration=0.7s}
- گام ت: Fade ساده (کلیک ۲، مدت ۱٫۰ ثانیه) {anim=fade click duration=1s}
