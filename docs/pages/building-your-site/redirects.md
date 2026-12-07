---
title: Redirects
description: Keep old addresses working when pages move.
order: 5
---

# Redirects

When a page moves, keep its old address working with a `redirects` list at the bottom of `config.json`:

```json
"redirects": {
  "/about-us": "/about",
  "/old-report": "/downloads/annual-report-2026.pdf",
  "/apply": "https://forms.example.org/apply"
}
```

- The left side is the old address on your site; the right side is an address on your site or a full URL.
- When the site is published, the list becomes a `_redirects` file.
- A redirect only applies when no page or article has that address, so a page always wins.
- A trailing slash doesn't matter: `/about-us/` redirects too.
- Visitors get a permanent redirect (308), so search engines move to the new address.
