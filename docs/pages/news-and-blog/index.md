---
title: News and blog
description: How a site's news works, where articles live, how to post one, and their addresses.
order: 3
---

# News and blog

A site's news is a folder of markdown files. Each file in `pages/news/` is one article; LessWordPress lists them newest first on the site's news page and in any news list, and gives each its own page.

| Part | File | Address |
|---|---|---|
| An article | `pages/news/<slug>.md` | `/news/<slug>` (or `/<slug>`, see [Articles at the site root](/news-and-blog/articles-at-the-site-root)) |
| The news page | `pages/news.html` | `/news` |
| The article page around each article | `pages/news_article_template.html` | (every article) |
| Card and article styles | `news.css` (shared) and your `styles.css` | |

## Posting

Add a markdown file to `pages/news/`. Its file name is the article's slug, and its front matter gives the title and date; see [Writing articles](/news-and-blog/writing-articles). The article goes live with the site's next publish.

## In this section

- [Writing articles](/news-and-blog/writing-articles): front matter, slugs, markdown, images, captions and call-outs
- [Thumbnails and the news list](/news-and-blog/thumbnails-and-the-news-list): the cards on the news page and elsewhere
- [The news page and article template](/news-and-blog/news-page-and-article-template): the two HTML files you can restyle
- [Articles at the site root](/news-and-blog/articles-at-the-site-root): `/my-article` instead of `/news/my-article`
