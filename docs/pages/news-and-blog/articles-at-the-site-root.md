---
title: Articles at the site root
description: Serve articles at /my-article instead of /news/my-article, for one article or all of them.
order: 4
---

# Articles at the site root

Articles normally live at `/news/<slug>`. Sites moving from WordPress often had their posts at `/<slug>`; to keep those addresses:

- **For every article**, add this to `config.json`:

  ```json
  "news": { "articlesAtSiteRoot": true }
  ```

- **For one article**, add `at_site_root: true` to its front matter. `at_site_root: false` keeps one article under `/news/` when the site setting is on.

An article's own setting wins over the site's.

- The old `/news/<slug>` address keeps working and forwards to the new one.
- A page with the same name wins: if `pages/about.html` exists, an article with the slug `about` at the site root can't be reached, because `/news/about` forwards to `/about` too. Give the article another slug.
- News cards link to each article's current address.
