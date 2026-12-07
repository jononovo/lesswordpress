---
title: Thumbnails and the news list
description: How article cards are built, how thumbnails appear, the news list's attributes and the classes to restyle it.
order: 2
---

# Thumbnails and the news list

Articles appear as cards: on the news page and wherever a site places the `news-list` module.

```html
<div data-module="news-list" data-heading="Latest news" data-limit="3"></div>
```

| Attribute | Default | Use |
|---|---|---|
| `data-limit` | 10 | How many articles, newest first, from 1 to 50 |
| `data-heading` | none | A heading above the cards |

## What a card shows

Each card links to the article and shows, in order:

1. the thumbnail, from the article's `thumbnail` front matter, cropped to a square (110 pixels; 80 on phones);
2. the title;
3. the date, and the author when there is one;
4. the description, when there is one.

An article without a thumbnail still gets the square, filled with the site's soft background colour, so cards line up.

## Thumbnails

- Put the image in the site's `images/` folder and its address in the front matter: `thumbnail: /images/news/spring-launch.jpg`.
- The card crops the image to fill the square, so keep the subject in the middle. Square or landscape images around 600 pixels wide work well.
- The article template can show the same image at full size with the `{{thumbnail}}` token; see [The news page and article template](/news-and-blog/news-page-and-article-template).

If thumbnails don't show on a site, check its `styles.css`: a rule hiding `.site-news-card-thumb` is the usual cause. LessWordPress always puts the thumbnail in the card.

## Restyling the cards

The cards' look comes from the shared `news.css`. Override any of these classes in your `styles.css`:

| Class | Part |
|---|---|
| `.site-news-cards-wrap`, `.site-news-cards-heading` | The block and its heading |
| `.site-news-cards`, `.site-news-card` | The list and each card |
| `.site-news-card-link` | The link around a card |
| `.site-news-card-thumb` | The thumbnail square (`img` inside) |
| `.site-news-card-body` | Title, meta and description |
| `.site-news-card-title`, `.site-news-card-meta`, `.site-news-card-author`, `.site-news-card-desc` | The text parts |

The news list is also covered in [Modules](/modules/news-list).
