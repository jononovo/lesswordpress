---
title: Carousels
description: Turn any row of items into a carousel with arrows, swipe and scroll.
order: 3
---

# Carousels

Mark the element that holds the slides with `data-carousel`. Each child element is a slide:

```html
<div class="quotes" data-carousel>
  <figure>…</figure>
  <figure>…</figure>
  <figure>…</figure>
</div>
```

LessWordPress adds a previous and a next arrow. The slides also swipe on phones and scroll with a trackpad. After the last slide, "next" goes back to the first.

## How many slides show

Three slides show at a time on wide screens, two under 992 pixels and one under 601 pixels. To change that, set `--site-carousel-per-view` in `styles.css`. Your setting applies at every width, so set the smaller screens too:

```css
.quotes { --site-carousel-per-view: 4; }
@media (max-width: 991px) { .quotes { --site-carousel-per-view: 2; } }
@media (max-width: 600px) { .quotes { --site-carousel-per-view: 1; } }
```

The gap between slides is `--site-carousel-gap` (24 pixels). The arrows are `.site-carousel-previous` and `.site-carousel-next`.
