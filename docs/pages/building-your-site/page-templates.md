---
title: Page templates
description: Write a page layout once and let many pages fill in only their own content.
order: 1
---

# Page templates

A page template is a layout shared by many pages: a banner, a sidebar, a call to action, with places for each page's own content.

1. Write the template in `page-templates/<name>.html`. Mark each place a page can fill with `<div data-slot="<place>">`. Every template needs a `page-body` place.

   ```html
   <section class="banner">
     <div data-slot="banner"><img src="/images/default-banner.jpg" alt=""></div>
   </section>
   <main class="content">
     <div data-slot="page-body"></div>
   </main>
   ```

   A place can hold default content, like the banner image above. It shows on every page that doesn't fill that place.

2. In a page, name the template in the `<head>`:

   ```html
   <meta name="page-template" content="standard">
   ```

3. Give the page's top-level elements `slot="<place>"` to put them in a template's place. Everything else goes into `page-body`.

   ```html
   <img slot="banner" src="/images/about-banner.jpg" alt="Our team at work">
   <h1>About us</h1>
   <p>…</p>
   ```

## Rules

- The page's `<title>` and `<meta name="description">` still come from the page.
- A page that names no template is shown exactly as written.
- A page that names a template that doesn't exist, or one without a `page-body` place, isn't found. Check the name if a page suddenly shows "not found".
- An element whose `slot` the template doesn't have stays in the page body.
- Markdown pages use templates too; see [Markdown pages](/building-your-site/markdown-pages).
