# Negar Visual Identity

## Shared Foundation

| Role | Color | Hex |
|---|---|---|
| Brand text and dark background | Ink | `#1E1B4B` |
| Primary | Violet | `#6D4AFF` |
| Secondary | Turquoise | `#14B8A6` |
| Accent (use sparingly) | Saffron | `#F5A524` |
| Light canvas | Paper | `#FAF7F2` |
| Dark canvas | Night | `#0F0E1A` |

**Typography:** Vazirmatn for Persian and UI, Sora for the Latin brand name, JetBrains Mono for code.

**Notes:**
- Image-generation models typically corrupt Persian text. The prompts below intentionally omit text; add typography manually in Figma or a vector editor.
- Generated outputs are rough concepts only. Redraw the final logo mark as clean vector SVG and test legibility at 16 px. (The JPEGs in `Logo/` are references; SVG versions are scheduled before Phase 2.)
- Do not use Turquoise (`#14B8A6`) or Saffron (`#F5A524`) for small text on light backgrounds.

---

## 1. Logo Concepts

### Concept A: "Noon of Presentation" (Selected)
The bowl of the Persian letter Noon (`ن`) drawn with a single reed-pen stroke, with a play triangle replacing the dot — uniting the name and the act of presenting.

```text
Flat vector logo mark, no text. A single bold calligraphic stroke shaped as a wide open bowl, like the Persian letter Noon, drawn with a reed-pen feel: thick at the bottom, tapered at the tips. Above the center of the bowl, in place of the dot, a small rounded play triangle pointing right. Bowl: gradient from violet #6D4AFF to turquoise #14B8A6. Triangle: saffron #F5A524. Background: solid warm paper #FAF7F2. Geometric precision, generous negative space, centered, 1:1, readable at 16px. No gradients on background, no shadows, no 3D, no mockup, no letters.
```

### Concept B: "Page Becoming a Slide"
Three layered rectangles transitioning from text lines to a bar chart.

```text
Flat vector logo mark, no text. Three overlapping rounded 16:9 rectangles fanned diagonally, showing the transformation from plain text into a presentation: the back one in ink #1E1B4B with two short right-aligned lines, the middle one in violet #6D4AFF, the front one in turquoise #14B8A6 with a simple three-bar chart. One small saffron #F5A524 spark at the top corner. Background warm paper #FAF7F2. Clean geometry, consistent corner radius, centered, 1:1. No shadows, no 3D, no letters.
```

### Concept C: "Code Knot"
The Markdown `#` symbol woven with inspiration from Persian girih geometry.

```text
Flat vector logo mark, no text. A hash symbol built from four interlaced ribbons that weave over and under each other, inspired by Persian girih geometry, with an eight-pointed star formed by negative space in the center. Ribbons alternate violet #6D4AFF and turquoise #14B8A6, a tiny saffron #F5A524 square in the center. Background ink #1E1B4B. Strict symmetry, thick lines, minimal detail, centered, 1:1. No shadows, no 3D, no letters.
```

---

## 2. Logo Variants

The prompts below target Concept A. Attach the selected logo mark image to preserve geometry.

### App Icon (Desktop and Mobile)

```text
Using the attached logo mark exactly as is, without redrawing it: create an app icon, 1024x1024. Rounded-square tile with a diagonal gradient from ink #1E1B4B to violet #6D4AFF. The bowl stroke in paper white #FAF7F2, the play triangle in saffron #F5A524. Mark occupies 62% of the tile, optically centered. Very subtle top light, flat modern style. No text, no device mockup.
```

### Monochrome and Favicon

```text
Using the attached logo mark: create a one-color version in solid black #000000 on pure white. Simplify for 16px legibility: thicker stroke, larger triangle, wider gap between them. Show only the mark, centered, 1:1. No gradients, no gray, no text.
```

### Horizontal Logotype
Set text manually: mark on the right, the Persian wordmark in Vazirmatn ExtraBold colored `#1E1B4B`, and `Negar` underneath in Sora with tight letter spacing. Keep the gap between mark and wordmark equal to the height of the play triangle.

### GitHub Banner (1280x640)

```text
Wide banner 2:1. Dark background #0F0E1A with a very faint Persian geometric grid. Right 40%: left empty and calm for a title to be added later. Left 60%: a floating plain-text editor card with abstract Markdown lines (hash marks and dashes as shapes), a glowing violet #6D4AFF to turquoise #14B8A6 stream flowing from it into a clean 16:9 slide showing abstract right-aligned heading bars, a code block and a small chart. One saffron #F5A524 accent. Flat, crisp, premium developer-tool aesthetic. No readable text, no logos of other products.
```

---

## 3. UI Mockup Prompts

### VS Code Extension

```text
High-fidelity UI mockup, 16:10, of a generic dark code editor with a slide extension. Far-left slim icon bar. Center-left: text editor with Markdown-like lines, JetBrains Mono style. Right: live preview panel with one large 16:9 slide (right-to-left layout: heading bar aligned right, three bullet bars, a left-to-right code block) and a thumbnail strip below. Top of panel: small export buttons as icons. Colors: background #0F0E1A, panels #1E1B4B, accent violet #6D4AFF, status highlights turquoise #14B8A6, one warning marker saffron #F5A524. Text shown as neutral placeholder bars, no readable text, no brand logos.
```

### Web App

```text
High-fidelity web app UI, desktop 1440x900, light theme, right-to-left layout. Top bar: empty logo slot at top right, file name placeholder, primary export button at top left in violet #6D4AFF with white icon. Right column: Markdown editor. Center-left: large 16:9 slide preview. Far left: narrow theme and animation inspector with color swatches and toggles. Background warm paper #FAF7F2, white cards, ink #1E1B4B text bars, turquoise #14B8A6 for active states. 12px corner radius, 8px spacing grid, airy, Vazirmatn-like proportions. Placeholder bars instead of text.
```

### Desktop App

```text
Desktop application window UI, 16:10, right-to-left layout, dark theme. Native-style title bar. Right sidebar: slide thumbnails numbered by dots. Center: large slide canvas. Bottom: animation timeline with colored blocks on horizontal tracks, read right to left: violet #6D4AFF entrances, turquoise #14B8A6 emphasis, saffron #F5A524 transitions. Left: properties panel. Background #0F0E1A, surfaces #1E1B4B, soft 1px borders. Placeholder bars instead of text, no brand logos.
```

### JetBrains Plugin

```text
UI mockup, 16:10, of a generic dark IDE with a tool window. Left: project tree as icons and bars. Center: Markdown editor with a gutter showing small slide-number markers. Right docked tool window: vertical stack of three slide previews, the active one outlined in violet #6D4AFF, compact toolbar above. Background #0F0E1A, panels #1E1B4B, turquoise #14B8A6 success indicator. Dense, professional, placeholder bars instead of text, no brand logos.
```

### Mobile Remote

```text
Mobile app UI, portrait 9:19.5, presentation remote, right-to-left. Top: large timer ring in turquoise #14B8A6. Middle: current slide preview, smaller next slide preview, speaker notes as bars. Bottom: two large thumb buttons, the next button (on the left side, pointing left) filled violet #6D4AFF, the previous button outlined. Dark background #0F0E1A, cards #1E1B4B, saffron #F5A524 marker for remaining time warning. No readable text, no device frame.
```

### Presenter View

```text
Presenter view UI, 16:9, dark, right-to-left. Large current slide on the right (65% width), next slide at upper left, speaker notes below it as placeholder bars, bottom strip with timer, progress bar filling from right to left in violet #6D4AFF to turquoise #14B8A6, and a saffron #F5A524 pointer tool icon. Background #0F0E1A, high contrast, very uncluttered, no readable text.
```
