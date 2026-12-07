---
title: Overview
description: What LessWordPress is, and how its sites are built and published for free on your own Cloudflare account.
---

# LessWordPress documentation

LessWordPress is a free alternative to WordPress. You run it on your own Cloudflare account, on the free plan, and your AI agent sets it up. It's open source under the MIT licence, at [github.com/jononovo/lesswordpress](https://github.com/jononovo/lesswordpress).

- **A site is a folder of files.** Pages are plain HTML or markdown, news is written in markdown, and `config.json` holds the colours, fonts and brand.
- **Each site is published as plain files on Cloudflare.** Visits are served straight from those files, so they're free and unlimited.
- **Forms post to a small Worker.** It saves each message in your Cloudflare D1 database and emails it to the site's notification address.

For now, you or your agent edit the site's files directly; a builder for your team comes later.

Pick a section from the menu, or start here:

- **[Building your site](/building-your-site)**: how a site is put together, plus page templates, sections, carousels, downloads, redirects and markdown pages.
- **[News and blog](/news-and-blog)**: writing articles, thumbnails, the news list and the article template.
- **[Modules](/modules)**: the forms, news list, video and docs menu you can place on any page.
- **[Publishing](/publishing)**: publishing a site with the CLI, preview links, domains and form emails.
