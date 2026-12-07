---
title: News list
description: The news-list module shows the site's latest articles as cards on any page.
order: 3
---

# News list

```html
<div data-module="news-list" data-heading="Latest news" data-limit="3"></div>
```

| Attribute | Default | Use |
|---|---|---|
| `data-limit` | 10 | How many articles, newest first, from 1 to 50 |
| `data-heading` | none | A heading above the cards |

Each card shows the article's thumbnail, title, date, author and description, and links to the article. Articles without a title or date are left out.

It's the list on the news page (`pages/news.html`) and works on any other page too, such as three cards on the home page. Thumbnails, card classes and restyling are covered in [Thumbnails and the news list](/news-and-blog/thumbnails-and-the-news-list).
