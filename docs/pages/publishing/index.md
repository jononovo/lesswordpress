---
title: Publishing
description: Checking a site on your computer, preview links, going live, domains, form emails and the spam check.
order: 5
---

# Publishing

A site is published to your own Cloudflare account, on the free plan. Each site becomes its own Worker holding the site's pages as plain files, so visits are free and unlimited. A small script on the same Worker takes form posts.

Publishing is done with the `lesswordpress` command in the LessWordPress repository. An AI agent can do all of it for you: hand it `skills/SETUP.md`.

## The commands

| Command | What it does |
|---|---|
| `npm run lesswordpress -- serve <site folder>` | Builds the site and runs it on your computer at http://localhost:8787, forms included |
| `npm run lesswordpress -- preview <site folder>` | Uploads the site as a new version and prints its preview link; the live site doesn't change |
| `npm run lesswordpress -- publish <site folder>` | Uploads the site and makes it live |

- Only files that changed are uploaded.
- A preview link shows that version to anyone who has the link.
- A site's first upload goes live straight away at its free `workers.dev` address.
- The site's id, from `id` in its `config.json`, names its Worker: `lesswordpress-site-<id>`.
- Every version is kept for going back to: **Workers & Pages › the site › Deployments** in Cloudflare's dashboard.

## A domain

Add `--domain example.org` to `publish`. The domain must be on your Cloudflare account; Cloudflare then adds the address record and the certificate. Once a site has a domain, publishing adds a `sitemap.xml` for it, unless the site has its own.

## Form emails and the spam check

- Every message sent through a [form](/modules/contact-form) is saved in your Cloudflare D1 database, in the `submissions` table.
- To have each one emailed:
  - turn on **Email Sending** for your domain in Cloudflare's dashboard;
  - verify the address that should receive them (Cloudflare emails it a link);
  - set the From and To addresses in `.env`.
  On the free plan, emails go only to verified addresses.
- With a Cloudflare **Turnstile** widget's keys in `.env`, forms check for spam before they send.

## Settings

Publishing reads its settings from a `.env` file in the repository: your Cloudflare account ID and API token, the salt for visitor IP hashes, and the optional Turnstile keys and form email addresses. `.env.example` lists each one. Git never stores `.env`.
