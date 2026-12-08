---
name: lesswordpress-wordpress-move
description: Move a WordPress site to LessWordPress so that it looks and behaves like the original at every old address. Use when the owner asks to move, migrate or copy a WordPress site. It takes seven steps, from listing every address to going live. The site format is in skills/SITE.md; publishing is in skills/SETUP.md, or skills/BUILDER.md with the builder.
---

# Moving a WordPress site

The aim is a site that looks and behaves like the original at every old address. Nothing is flattened: a carousel stays a carousel, a menu overlay stays an overlay, a form still sends. Take the steps in order; the last two check the first five.

Send every request with an honest user agent, such as `lesswordpress-move (+https://github.com/jononovo/lesswordpress)`, never one that pretends to be a browser. If the host refuses it, use the Wayback Machine (step 2).

## 1. List every address

- **Sitemaps**: `/wp-sitemap.xml` (WordPress 5.5 and later), `/sitemap_index.xml` (Yoast) or `/sitemap.xml`.
- **The REST API**: `/wp-json/wp/v2/pages`, `/wp-json/wp/v2/posts` and `/wp-json/wp/v2/media`, with `?per_page=100&page=2` and so on. Take titles, dates, slugs and featured images from it, but copy each page's content from the rendered page: the API's content holds blocks the page never shows.
- **Menus**: the links in the rendered header and footer, mobile menu included.
- **Uploaded files**: every `/wp-content/uploads/…` address the pages link to, and the media list.

Keep the list in a file: address, kind (page, post, file), title, date, slug. Every later step works from it.

## 2. Capture the original

- **HTML**: each page as served.
- **Screenshots**: each page, full length, at 390, 768 and 1280 pixels wide, with a headless browser.
- **Files**: download the images and documents. If the host blocks the download, take the Wayback Machine's copy: `https://web.archive.org/web/2024id_/<address>` (the `id_` returns the file as it was, without the archive's frame).

## 3. List each page's interactive parts

Menus and overlays, carousels, accordions, tabs, video popups and forms. Write down what each one does and where it sits. Each comes across:

| On the WordPress page | In LessWordPress |
|---|---|
| A carousel or slider | `data-carousel` on the element that holds the slides (`docs/pages/building-your-site/carousels.md`) |
| A YouTube popup | `data-video-popup` on the link, or the `explainer-video` module |
| A contact or enquiry form | `<form data-form>`, or the `contact-form` and `funder-inquiry-form` modules |
| An accordion | `<details>` and `<summary>` |
| A list of recent posts | the `news-list` module |

Anything that can't come across is reported to the owner before building starts, with what you'd do instead.

## 4. Rebuild in the site format

Follow `skills/SITE.md`'s build order: `resources/brand.md`, `config.json` (colours, fonts, menu), `header.html` and `footer.html`, page templates, sections, then the pages. Posts become markdown files in `pages/news/` with `title` and `date` in their front matter. Documents go in `downloads/`, images in `images/`.

## 5. Keep the old addresses

- **Pages** keep their slugs.
- **Posts** stay at the site root when WordPress had them there (`docs/pages/news-and-blog/articles-at-the-site-root.md`), else at `/news/<slug>`.
- **Everything else** goes in the redirect list (`docs/pages/building-your-site/redirects.md`): `?p=` links, `/category/…`, `/tag/…`, `/author/…`, date archives, `/feed/`, and `/wp-content/uploads/…` addresses that moved to `/images/` or `/downloads/`.

## 6. Compare

- **Preview** the site on this computer (`npm run lesswordpress -- serve <site folder>`) or in the builder.
- **Screenshots**: take step 2's again and set each pair side by side, or diff them pixel by pixel. Fix what differs.
- **Crawl** every address on the list: each answers 200, or redirects to a page that does. Titles and descriptions match the original's. Each form arrives in submissions.

## 7. Go live

- **The owner reviews** the preview link.
- **Publish**, then attach the domain.
- **DNS**: change only the website's records. Leave the mail records (MX, and the SPF, DKIM and DMARC TXT records) as they are.
- **Keep the old host** until a crawl of the real domain passes.
