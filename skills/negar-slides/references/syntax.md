# Negar Markdown Syntax Reference

## Frontmatter

```yaml
---
title: عنوان ارائه
subtitle: زیرعنوان کوتاه
author: نام ارائه‌دهنده
date: ۱۴۰۵
lang: fa          # fa | en
dir: rtl          # rtl | ltr
digits: persian   # persian | latin | auto
theme: negar-light # negar-light | negar-dark | ./custom-theme.yaml
aspectRatio: 16:9 # 16:9 | 4:3
header: عنوان کوتاه هدر
footer: نام درس یا دانشگاه
progressBar: true
transition: fade  # none | fade | push | wipe | split | cut | morph
---
```

> Do **not** add `plugins:` in frontmatter (`NEG-PLUGIN-001`). Pass trusted plugins only via CLI `--plugin <path>`.

## Slide Separators & Attributes

- Separate slides with a standalone `---` line.
- Put slide attributes on the heading: `## عنوان {layout=comparison}`, `## گام بعدی {transition=morph}`, `## عنوان {dir=ltr}`.
- Built-in layouts: `title`, `content`, `two-column`, `comparison`, `quote`, `timeline`, `toc`, `full-bleed`, `section`, `blank`, `image`, `code`, `table`, `quiz`.
- Element attributes go at the **end of the same line**:
  - `- نکته اول {anim=fade click}`
  - `# عنوان {morph=hero}`
  - Supported effects: `appear`, `fade`, `fly`, `wipe`, `zoom`.
  - Triggers: `click`, `with`, `after`.

## Columns & Comparison

```markdown
::: comparison 50/50
### روش اول
- نکته الف
+++
### روش دوم
- نکته ب
:::
```

## Timeline & Quiz

```markdown
::: timeline
- **۱۴۰۲** — آغاز پژوهش
- **۱۴۰۳** — پیاده‌سازی اولیه
- **۱۴۰۴** — ارزیابی نهایی
:::

::: quiz
question: پیچیدگی زمانی مرتب‌سازی ادغامی چیست؟
- الف) O(n)
- ب) O(n log n)
- ج) O(n^2)
answer: ب
explanation: در هر سطح درخت بازگشت O(n) کار انجام می‌شود و عمق درخت log n است.
:::
```

## Code, Steps, Callouts & Sandboxed Source

````markdown
```ts {steps="1-2|3-4" callout="2: شرط پایه | 3: فراخوانی بازگشتی"}
function fact(n: number): number {
  if (n <= 1) return 1;
  return n * fact(n - 1);
}
```
````

Include external local code inside deck root:

````markdown
```ts {src="./src/example.ts" lines=10-25}
```
````

## Math & Citations

- Inline math: `$T(n) = 2T(n/2) + n$`
- Display math: `$$\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$$`
- BibTeX: set `bibliography: ./refs.bib` and `citationStyle: ieee` (or `apa`), cite with `[@key1, @key2]`.

## Diagrams, Charts, QR, Memory & Algorithms

```markdown
::: mermaid
flowchart TD
  Start["شروع"] --> Check{"شرط؟"}
  Check -->|"بله"| Done["پایان"]
:::

::: chart
type: bar
title: مقایسه زمان اجرا
data: ./assets/results.csv
x: بار
y: Baseline, Proposed
:::

::: qr
url: https://github.com/ali-amirabadi/Negar
label: مخزن پروژه
ecc: M
:::

::: memory
title: چیدمان پشته و هیپ
stack:
  - n = 4
  - arr = ptr:buf1
heap:
  - id: buf1
    label: آرایه
    cells: [10, 20, 30, 40]
    highlight: [1, 2]
:::

::: algorithm mergesort
title: مرتب‌سازی ادغامی
input: [38, 27, 43, 3]
:::

::: algorithm bfs
title: پیمایش عرضی
start: S
edges:
  - S -> A, B
  - A -> C
  - B -> C
:::
```

## Slide vs Handout & Speaker Notes

```markdown
::: only slide
نسخه کوتاه برای نمایش روی پرده
:::

::: only handout
توضیح تکمیلی ویژه جزوه چاپی
:::

::: notes
یادداشت ارائه‌دهنده (در خروجی اسلاید دیده نمی‌شود).
:::
```
