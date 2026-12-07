---
title: Docs menu
description: The docs-menu module builds a documentation site's left-hand menu from its markdown pages.
order: 5
---

# Docs menu

```html
<div data-module="docs-menu" data-heading="Documentation"></div>
```

The menu on the left of this site. It lists the site's [markdown pages](/building-your-site/markdown-pages) as a tree: each folder is a section that opens into its pages, the section holding the page you're on starts open, and that page is highlighted.

| Attribute | Default | Use |
|---|---|---|
| `data-heading` | none | Text above the menu |
| `data-folder` | the whole site | List only one folder's pages, the folder's own page first |

## Order and titles

- The home page (`pages/index.md`) comes first.
- Then entries by their `order` front matter, smallest first, then by title. Entries without an order come after.
- A folder takes its title, order and link from its `index.md`. Without one it's titled from its name (`getting-started` becomes "Getting started").
- A page's title is its `title` front matter, else its first `# ` heading, else its file name.
- HTML pages and news articles aren't listed.

## Styling

`.site-docs-menu`, `.site-docs-menu-heading`, `.site-docs-menu-list`, `.site-docs-menu-folder`, `.site-docs-menu-folder-title` and `.site-docs-menu-link`; the current page's link has `aria-current="page"`.
