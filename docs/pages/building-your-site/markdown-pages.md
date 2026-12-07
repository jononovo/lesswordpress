---
title: Markdown pages and documentation sites
description: Write pages as markdown files in folders, and give the site a left-hand menu built from them, like this documentation.
order: 6
---

# Markdown pages and documentation sites

Any `.md` file under `pages/` is a page. This documentation is built that way: every page is a markdown file, folders become the sections in the menu on the left, and one page template puts the menu beside each page.

## Addresses

| File | Address |
|---|---|
| `pages/index.md` | `/` (the home page) |
| `pages/faq.md` | `/faq` |
| `pages/getting-started/index.md` | `/getting-started` (the folder's own page) |
| `pages/getting-started/images.md` | `/getting-started/images` |

- An HTML page with the same address wins over a markdown page.
- `pages/news/` stays the news articles' folder; markdown files there are articles, not pages.
- Use letters, numbers, hyphens and underscores in file and folder names.

## Front matter

All optional:

```markdown
---
title: Images
description: Uploading images and copying their addresses.
order: 3
page_template: docs
---

# Images

The page itself, in markdown.
```

| Field | Use |
|---|---|
| `title` | The browser tab and the menu. Without it, the page's first `# ` heading, else the file name |
| `description` | The page's search and sharing description |
| `order` | Its place in the menu among its neighbours; pages without one come after, by title |
| `page_template` | The [page template](/building-your-site/page-templates) to draw the page in |

The markdown is the same as in news articles: tables, image sizes and captions, call-outs. See [Writing articles](/news-and-blog/writing-articles). Markdown can't hold modules or sections; put those in the page template.

## One template for every markdown page

Instead of naming a template in every page, set it once in `config.json`:

```json
"markdownPages": { "pageTemplate": "docs" }
```

A page's own `page_template` still wins. The page's markdown fills the template's `page-body` place.

## The menu on the left

The [docs menu](/modules/docs-menu) module builds the menu from your markdown pages. Put it in the template beside the page body:

```html
<!-- page-templates/docs.html -->
<div class="docs-layout">
  <aside class="docs-sidebar"><div data-module="docs-menu"></div></aside>
  <article class="docs-content"><div data-slot="page-body"></div></article>
</div>
```

Each folder is a section that opens into its pages. A folder's `index.md` gives the section its title, its place and its own page. The section holding the page you're on starts open, and that page is highlighted.

Then add a little CSS for the two columns in `styles.css`. This documentation's own `styles.css` and `page-templates/docs.html`, in the `docs/` folder of the LessWordPress repository, are a good starting point.
