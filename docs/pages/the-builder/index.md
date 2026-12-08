---
title: The builder
description: The web app your team edits sites in, from signing in and the live preview to Stitch, publishing, versions, members, locks and domains.
order: 6
---

# The builder

The builder is a web app for your team, on your own Cloudflare account. Your agent sets it up with `skills/BUILDER.md`. Open its address, enter your email, and type the code Cloudflare emails you. Only members get in.

## Sites

The **Sites** screen shows a card for each site, marked when it has unpublished changes, isn't online yet, or is locked. **Add new site** makes one **From template**, or **Import**s a folder or a zip, such as a download from another site. Open a site for its **Dashboard**, **Files**, **News**, **Versions** and **Images**.

## Files

The file tree sits beside the editor. **Code** shows the open file and **Preview** shows its page as it will look, drawn from your unsaved changes too. Changes stay in this browser until **Save** or **Discard**, so a closed tab doesn't lose them. Above the tree you can make a new file or upload one; a file's **⋯** menu renames, moves or deletes it.

## Stitch

**Stitch**, the tab beside **Files**, is an AI assistant that edits the site for you: ask for a change, and it reads and edits the files. Its edits land as unsaved changes, so you look at the preview and **Save** them, or **Discard**. When it's unsure, it asks you to pick an option.

Stitch uses Cloudflare's own AI model, free up to 10,000 Neurons a day, about 20 small edits. Past that it tells you, and it's back after midnight UTC. With an Anthropic key set on the builder, it uses Claude instead.

## Drafts and publishing

If your role can publish, your saves go into a **draft**, and visitors keep seeing the live site. The bar at the top says so:

- **Preview draft** shows the draft as the site.
- **Share preview** uploads it and gives you a link to send someone.
- **Publish** makes the draft live and puts the site online.
- **Discard…** throws the draft away.

If your role can't publish, your saves change the live version straight away, and the site shows **Not online yet** until someone who can publish clicks **Put online**.

## Versions

**Save backup** keeps a copy of the live version. Each version's **⋯** menu downloads it as a zip (its files, its images, and an offline viewer that opens in any browser), and **Restore** makes an older version live again. Admins can also **Upload zip** as a new live version.

## Members and roles

Admins add people in **Members**, by email, with one of three roles:

- **Admin**: everything, including sites, members, domains and **Master Files**.
- **Editor**: files, images and versions; publishing; locking and unlocking.
- **News contributor**: new articles under `pages/news/`, and image uploads.

## Locks

A site's **⋯** menu on the **Sites** screen locks it. A locked site takes no changes, from anyone, except new articles and image uploads, until it's unlocked.

## Domains

A site's **Dashboard** connects a domain to it. The domain must be on your Cloudflare account; Cloudflare adds its record and certificate, which can take a few minutes.

## For agents

Your agent can do the same work from a terminal with the `lesswordpress` command: `npm run lesswordpress -- --help` lists the builder's commands, and `skills/BUILDER.md` gives it access.
