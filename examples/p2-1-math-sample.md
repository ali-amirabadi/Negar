---
title: نمونه‌ی ریاضی LaTeX و OMML — فاز ۲ (توقف ۲)
author: تیم نگار
lang: fa
digits: persian
theme: negar-light
transition: fade
aspectRatio: "16:9"
---

# ریاضی بومی و قابل ویرایش در PowerPoint {.title-slide}

فرمول‌های نمایشی و درون‌خطی با **OMML** (قابل ویرایش در Equation Editor) — توقف ۲ فاز ۲

---

## ۱. فرمول درون‌خطی وسط جمله‌ی فارسی + انیمیشن روی بولت

- پیچیدگی زمانی مرتب‌سازی ادغامی برابر با $O(n \log n)$ است {anim=fade-up click duration=0.5s}
- رابطه‌ی بازگشتی به‌صورت $T(n) = 2T(n/2) + n$ تعریف می‌شود {anim=fade with delay=0.2s duration=0.5s}
- نسبت کسر ساده $\frac{a + b}{c - d}$ در وسط متن بدون برهم‌زدن جهت فارسی {anim=appear click}

---

## ۲. فرمول‌های نمایشی قابل‌ویرایش با انیمیشن

$$ {anim=fade-up click duration=0.6s}
\sum_{i=1}^{n} i^2 = \frac{n(n+1)(2n+1)}{6}
$$

$$ {anim=fly-left after=0.3s duration=0.6s}
\lim_{x \to 0} \frac{\sin x}{x} = 1
$$

---

## ۳. ماتریس، ریشه، اندیس و توان

$$ {anim=fade-up click duration=0.6s}
\begin{pmatrix} a & b \\ c & d \end{pmatrix}
$$

$$ {anim=fade click duration=0.6s}
T_k^2(n) = 2T_{k-1}\left(\frac{n}{2}\right) + \sqrt[3]{8} + \sqrt{x^2 + y^2}
$$

---

## ۴. متن فارسی داخل `\text{...}`

$$ {anim=fade-up click duration=0.6s}
f(n) = \begin{cases} 1 & \text{اگر } n \le 1 \\ f(n-1) + f(n-2) & \text{در غیر این صورت} \end{cases}
$$

::: notes
روی هر فرمول کلیک کنید و در PowerPoint بررسی کنید که همگی در Equation Editor قابل ویرایش هستند.
:::
