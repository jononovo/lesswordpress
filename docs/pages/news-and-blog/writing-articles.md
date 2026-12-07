---
title: Writing articles
description: Front matter, slugs, and everything an article's markdown can do, including images, captions and call-outs.
order: 1
---

# Writing articles

## Front matter

Every article starts with front matter between `---` lines:

```markdown
---
title: Spring programme launch
date: 2026-12-07
description: One line for the article card and search results.
author: Thandi Mokoena
thumbnail: /images/news/spring-launch.jpg
---

The article, in markdown.
```

| Field | Required | Use |
|---|---|---|
| `title` | yes | The article's heading, the card and the browser tab |
| `date` | yes | `YYYY-MM-DD`. Sets the order (newest first) and shows as "December 7, 2026" |
| `description` | no | The line under the title on cards, and the page's description |
| `author` | no | Shown after the date: "December 7, 2026 · Thandi Mokoena" |
| `thumbnail` | no | The image on the article's card; see [Thumbnails and the news list](/news-and-blog/thumbnails-and-the-news-list) |
| `at_site_root` | no | `true` serves the article at `/<slug>`; see [Articles at the site root](/news-and-blog/articles-at-the-site-root) |

An article without a `title` or `date` is hidden from the public site.

## Slugs

The file name without `.md` is the slug, and the slug is the address: `pages/news/spring-launch.md` is at `/news/spring-launch`.

- Lowercase letters, numbers and hyphens, starting and ending with a letter or number.
- Up to 100 characters.
- Renaming a published article breaks links to it; add a [redirect](/building-your-site/redirects) from the old address.

## Markdown

Articles use GitHub-flavoured markdown: headings, **bold**, *italics*, ~~strikethrough~~, links, lists, task lists, tables, footnotes and code blocks. HTML written inside the markdown isn't rendered; it shows as text.

Write links and images from the site's root, so `[our team](/about)` and `/images/…` work on every address of the site.

## Images and captions

```markdown
![Volunteers at the spring launch](/images/news/launch-crowd.jpg "size=large align=center")
```

- The text in the square brackets is both the image's description and its caption under the image.
- The part in quotes sets the size and position. Both are optional.

| Setting | Values | Default |
|---|---|---|
| `size` | `small`, `medium`, `large` (the full width) | `medium` |
| `align` | `left`, `center`, `right` (left and right let text wrap around the image) | `center` |

Images in articles are wrapped in `<figure class="news-image">` with a `<figcaption class="news-image-caption">`, which your `styles.css` can restyle.

## Call-outs

A quote in markdown becomes a call-out box:

```markdown
> Applications close on 31 January.
```

It's drawn with the `news-callout` class, so a site can give call-outs its own look in `styles.css`.
