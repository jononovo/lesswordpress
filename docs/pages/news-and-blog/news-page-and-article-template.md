---
title: The news page and article template
description: The two HTML files that frame a site's news, and the tokens the article template takes.
order: 3
---

# The news page and article template

Two files frame a site's news. Both can be restyled or rewritten.

## The news page: pages/news.html

The page at `/news`. It's an ordinary HTML page, usually a heading and a news list:

```html
<section class="site-news-page-hero">
  <div class="site-container"><h1>News</h1></div>
</section>
<section class="site-news-page-body">
  <div class="site-container">
    <div data-module="news-list" data-limit="20"></div>
  </div>
</section>
```

Without this file, `/news` isn't found; the articles still work at their own addresses.

## The article template: pages/news_article_template.html

The page around each article. It must contain the place where the article's markdown goes:

```html
<div data-slot="news-body"></div>
```

Without that place, or without the file, articles aren't found.

The template can use these tokens, which are filled in for each article:

| Token | Becomes |
|---|---|
| `{{title}}` | The article's title |
| `{{date}}` | The date as "December 7, 2026" |
| `{{date_iso}}` | The date as `2026-12-07`, for `<time datetime="…">` |
| `{{author}}` | The author, or nothing |
| `{{author_suffix}}` | " · Author", or nothing when there's no author |
| `{{description}}` | The description, or nothing |
| `{{thumbnail}}` | The thumbnail's address, or nothing |
| `{{back_url}}` | The address of the news page |

For example:

```html
<article class="site-article">
  <div class="site-container site-article-inner">
    <p class="site-article-back"><a href="{{back_url}}">&larr; All news</a></p>
    <h1 class="site-article-title">{{title}}</h1>
    <p class="site-article-meta"><time datetime="{{date_iso}}">{{date}}</time>{{author_suffix}}</p>
    <div class="site-article-body"><div data-slot="news-body"></div></div>
  </div>
</article>
```

Unknown tokens become nothing. The template's own `<title>` isn't used; the browser tab shows the article's title.

## Styles

The default classes (`.site-news-page-*`, `.site-article*`, `.site-container`) are styled in the shared `news.css`, loaded on every page before your `styles.css`, so any rule can be overridden there.
