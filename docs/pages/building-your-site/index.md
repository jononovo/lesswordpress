---
title: Building your site
description: The files every site has, theming with config.json, the brand spec, analytics, and the header and footer.
order: 2
---

# Building your site

Every site is a folder of files. When the site is published, LessWordPress puts them together into plain HTML pages:

| File or folder | What it holds |
|---|---|
| `config.json` | Colours, fonts, the brand name and logo, page titles, analytics, redirects |
| `header.html`, `footer.html` | Shown on every page |
| `styles.css` | The site's own CSS, on top of the shared base styles |
| `pages/index.html` | The home page at `/` |
| `pages/<name>.html` | Any other page, at `/<name>` (folders too: `pages/about/team.html` at `/about/team`) |
| `pages/<path>.md` | A [markdown page](/building-your-site/markdown-pages) |
| `pages/news.html`, `pages/news/` | The news page and articles; see [News and blog](/news-and-blog) |
| `page-templates/`, `sections/` | [Page templates](/building-your-site/page-templates) and [sections](/building-your-site/sections) |
| `images/`, `downloads/` | Images, and [documents for visitors](/building-your-site/downloads) |
| `resources/brand.md` | The site's brand spec, for people and agents |

A page is a full HTML document. Its `<title>` and `<meta name="description">` go in its `<head>`; its `<body>` is drawn between the header and footer.

## Theming with config.json

- The `theme` block sets colours, fonts, font sizes and corner radii. They become CSS variables on every page (`--site-color-primary`, `--site-font-heading`, `--site-radius-default` and so on), so a change reaches the whole site without touching CSS. The usual colours are `primary`, `accent`, `background`, `foreground`, `muted` and `border`; any extra colour you add becomes a variable too.
- A font's `stack` is what pages use. LessWordPress doesn't load web fonts for you; to use one, add its `<link>` to `header.html`.
- The `brand` block holds the name, tagline, logo and favicon (`brand.logo.favicon` is used as the page icon).
- The `meta` block holds the default title, the title template (`%s · My Site`), the default description and the sharing image.

## Analytics

Set `tracking.gaId` to your Google Analytics measurement ID (`G-…`) and the tag loads on every page. For more tags (a second GA property, Google Ads `AW-…`, a Google tag `GT-…`), list them in `tracking.gtagIds`:

```json
"tracking": {
  "gaId": "G-XXXXXXX",
  "gtagIds": ["AW-1234567", "GT-ABC123"]
}
```

Paste the ID only, never Google's `<script>` snippet.

## Brand voice (resources/brand.md)

`resources/brand.md` is the human spec for the site: who it's for, its tone of voice, its look, and why the colours and type were chosen. `config.json` holds the actual values. When something fundamental changes, update `brand.md` first and `config.json` second. Both live in the site folder, so anyone you hand the site to gets the brand context.

## Header and footer

`header.html` and `footer.html` appear on every page. Write them as fragments, with no `<html>`, `<head>` or `<body>`. They can hold modules and sections like any page.

## Links and addresses

Write links and image addresses from the site's root: `/about`, `/images/logo.png`, `/downloads/report.pdf`. Every site is served from the root of each of its addresses (its `workers.dev` address, its preview links and its own domain), so they work the same on all of them.
