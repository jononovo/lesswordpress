---
title: Modules
description: Interactive blocks you place in a page with one line of HTML, and how to configure them.
order: 4
---

# Modules

Pages are plain HTML, but you can place an interactive block by writing a `<div>` with a `data-module` attribute. LessWordPress swaps in the real block when it shows the page:

```html
<div data-module="contact-form" data-heading="Get in touch"></div>
```

- The marker must be a `<div>`. Its other `data-*` attributes configure the block (`data-inquiry-label` becomes the `inquiry-label` setting).
- Other attributes on the marker, like `class` or `style`, are dropped; the module draws its own markup.
- Markers work in pages, `header.html`, `footer.html`, page templates and sections. Markdown pages and news articles can't hold them; put them in the page template around the markdown.
- If a `data-module` name doesn't exist, a red dashed box shows where the block should be, so a typo is easy to spot.

| Module | What it is |
|---|---|
| [`contact-form`](/modules/contact-form) | A contact form; messages are saved in D1 and emailed |
| [`funder-inquiry-form`](/modules/funder-inquiry-form) | An intake form for funders and partners |
| [`news-list`](/modules/news-list) | Cards for the site's latest articles |
| [`explainer-video`](/modules/explainer-video) | A video tile that plays YouTube in a popup |
| [`docs-menu`](/modules/docs-menu) | The left-hand menu of a documentation site |

Modules are part of LessWordPress itself, so sites can't change what they do, only how they look (each has classes you can restyle in `styles.css`).
