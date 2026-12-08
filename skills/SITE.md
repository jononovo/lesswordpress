---
name: lesswordpress-site
description: Build a new LessWordPress site or change an existing one by working on its site folder. Use when the owner asks for a site, a page, a change of look, news, a form, a download or a redirect. Covers the folder shape, the build order for a new site, the building blocks and the mistakes that break pages. Previewing and publishing are in skills/SETUP.md.
---

# Building and editing a LessWordPress site

A LessWordPress site is a folder of plain files. You write the files; LessWordPress turns them into HTML pages when the site is previewed or published.

The rules and examples for each feature are in `docs/pages/`, written for people. This skill gives the order of work and the traps, and links to the page for each feature: read that page before you use the feature. When the owner asks how something works, link them the one docs page that covers it.

Read **Gotchas** before you write any file.

## Folder shape

```
config.json                        theme, brand, page titles, analytics, redirects
header.html                        shown above every page
footer.html                        shown below every page
styles.css                         the site's CSS, over the shared base styles
resources/brand.md                 the brand spec
pages/index.html                   the home page, at /
pages/<name>.html                  any other page, at /<name>
pages/<path>.md                    a markdown page, at /<path>
pages/contact.html                 the contact form's page, at /contact
pages/news.html                    the news page, at /news
pages/news_article_template.html   the page around each article
pages/news/<slug>.md               one article per file, at /news/<slug>
page-templates/<name>.html         layouts that pages name
sections/<name>.html               blocks placed by name
images/                            images, at /images/...
downloads/                         files for visitors, at /downloads/...
```

What each file holds: `docs/pages/building-your-site/index.md`. A site without news leaves out `pages/news.html`, `pages/news_article_template.html` and `pages/news/`.

## Building a new site

Work in this order, and stop for the owner's review at step 4.

1. **`resources/brand.md`.** Write it first; every later choice follows from it. Give it these sections:
   - **Goal:** what the site is for, in two sentences.
   - **Audience:** who it speaks to.
   - **Identity:** name, tagline, voice and a one-line positioning.
   - **Visual style:** primary colour (hex), accent, the mood of the type, the imagery.
   - **Open questions:** what you assumed, for the owner to confirm.

   Don't invent facts. When the owner names an organization, look it up on the web. Mark anything you can't confirm with `TODO:`.

2. **`config.json`.** `brand.md`'s visual choices as values. When the two disagree, fix `brand.md` first, then `config.json`.

   ```json
   {
     "id": "<site-id>",
     "displayName": "<Site name>",
     "brand": {
       "name": "<Site name>",
       "tagline": "…",
       "identityLine": null,
       "logo": { "primary": "/images/logo.svg", "favicon": "/images/favicon.png" },
       "supportEmail": null
     },
     "meta": {
       "defaultTitle": "<Site name>",
       "titleTemplate": "%s · <Site name>",
       "defaultDescription": "…",
       "ogImage": "/images/og.png"
     },
     "theme": {
       "colors": {
         "primary": "#…",
         "accent": "#…",
         "background": "#ffffff",
         "foreground": "#0f172a",
         "muted": "#475569",
         "border": "#e2e8f0"
       },
       "fonts": {
         "heading": {
           "family": "system-ui",
           "stack": "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
           "weights": [600, 700],
           "sizes": { "h1": "2.4rem", "h2": "1.7rem", "h3": "1.25rem", "h4": "1.1rem" }
         },
         "body": {
           "family": "system-ui",
           "stack": "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
           "weights": [400, 500, 600],
           "sizes": { "base": "1rem", "small": "0.9rem", "large": "1.1rem" }
         }
       },
       "radius": { "default": "10px", "small": "6px" }
     },
     "tracking": { "gaId": null, "gtagIds": [] }
   }
   ```

   Each value becomes a CSS variable: `theme.colors.<key>` is `--site-color-<key>`, `theme.radius.<key>` is `--site-radius-<key>`, a heading size is `--site-font-size-<key>`, a body size is `--site-font-size-body-<key>`, and the two `stack`s are `--site-font-heading` and `--site-font-body`. The blocks are explained in `docs/pages/building-your-site/index.md`.

3. **`header.html`, `footer.html`, `styles.css` and `pages/index.html`, together.** The home page means little without its frame, and styles only make sense in context. The header and footer are fragments; every page is a full HTML document:

   ```html
   <!DOCTYPE html>
   <html lang="en">
   <head>
     <title>Home</title>
     <meta name="description" content="…">
   </head>
   <body>
     <!-- the page's sections -->
   </body>
   </html>
   ```

4. **The owner's review.** Show the owner the home page. Make every change they ask for before you add pages: the header, footer, type and colours appear on every page.

5. **`pages/contact.html`.** A page with the `contact-form` module (`docs/pages/modules/contact-form.md`), and a link to `/contact` in `header.html`.

6. **News, if the site has any.** `pages/news.html`, `pages/news_article_template.html` and one `pages/news/<slug>.md` per article. Start the two HTML files from the examples in `docs/pages/news-and-blog/news-page-and-article-template.md`; front matter and markdown are in `docs/pages/news-and-blog/writing-articles.md`.

## Editing a site

Read `resources/brand.md` first, then change only what the owner asked for. Keep a page's carousels, video popups and forms when you rewrite it. A brand change, such as a colour, a font or the voice, goes into `brand.md` before `config.json`.

## Building blocks

| To add | Write | Rules and examples |
|---|---|---|
| A layout many pages share | `page-templates/<name>.html`; a page names it with `<meta name="page-template" content="<name>">` | `docs/pages/building-your-site/page-templates.md` |
| A block placed on many pages | `sections/<name>.html`, placed with `<div data-section="<name>"></div>` | `docs/pages/building-your-site/sections.md` |
| A carousel | `data-carousel` on the element that holds the slides | `docs/pages/building-your-site/carousels.md` |
| A form, news list, video or docs menu | `<div data-module="<name>">` with the module's `data-*` attributes | `docs/pages/modules/index.md`, then the module's own page |
| A YouTube video in a popup | the `explainer-video` module, or `data-video-popup` on a YouTube link | `docs/pages/modules/explainer-video.md` |
| A page written in markdown | `pages/<path>.md` | `docs/pages/building-your-site/markdown-pages.md` |
| A file to download | the file in `downloads/`, linked as `/downloads/<name>` | `docs/pages/building-your-site/downloads.md` |
| An old address that still works | an entry in `redirects` in `config.json` | `docs/pages/building-your-site/redirects.md` |

The modules are `contact-form`, `funder-inquiry-form`, `news-list`, `explainer-video` and `docs-menu`. Use only the attributes a module's page lists. A site can't add a module of its own; if the owner needs one, tell them it takes a change to LessWordPress itself.

## Gotchas

- **`header.html` and `footer.html` are fragments:** no `<html>`, `<head>`, `<body>`, `<title>` or `<meta>`. A `<title>` there does nothing.
- **From a page's `<head>`, only `<title>`, `<meta name="description">` and `<meta name="page-template">` are used.** Everything else there is dropped: CSS goes in `styles.css`, font `<link>`s in `header.html`.
- **Don't write `<link rel="icon">` or Open Graph tags.** The page icon and sharing image come from `brand.logo.favicon` and `meta.ogImage` in `config.json`.
- **Web fonts don't load by themselves.** A font's `family` is only a label; pages use its `stack`. Add the font's `<link>` to `header.html` and put its name first in `stack`.
- **Use the CSS variables** (`var(--site-color-primary)`), not fixed colours and fonts, or later changes to `config.json` won't reach the site. The shared base styles load before `styles.css`: override only the rules in your way.
- **Write every link and image address from the site root** (`/about`, `/images/logo.svg`), with no domain, so it works on every address of the site.
- **Module markers are `<div>`s.** Only their `data-*` attributes are kept; `class`, `id` and `style` are dropped. A typo in the name (`contact_form`) shows a red dashed box.
- **Don't put a recipient address on a form module.** Form emails go to the site's notification address, which is set at publish.
- **Markdown pages and articles can't hold modules, sections or HTML;** HTML shows as text. Put modules and sections in the page template.
- **A page that names a missing template, or a template without `<div data-slot="page-body">`, isn't found.**
- **Without `pages/news_article_template.html`, or without `<div data-slot="news-body"></div>` in it, no article is found.**
- **An article without `title` or `date` in its front matter is hidden.** Check the front matter first when one is missing.
- **Front matter that doesn't parse hides its page or article, without a warning.** The usual cause is a colon and a space inside a value (`description: Steps: one, two`): reword it, or put the value in quotes.
- **An article's file name is its address:** lowercase letters, numbers and hyphens. Renaming a published article breaks links to it; add a redirect from the old address.
- **A page beats a redirect with the same address, and an HTML page beats a markdown page.**
- **Each file can be up to 25 MiB, and a site can have up to 20,000 files,** pages and images included.

## Previewing and publishing

See `skills/SETUP.md`.
