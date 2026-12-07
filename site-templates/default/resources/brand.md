---
name: New Site
description: Brand document for this site — goal, ethos, audience, identity, visual style. Replace the placeholders below before going live.
id: <site-id>
domains: []
status: draft
created: <YYYY-MM-DD>
last_updated: <YYYY-MM-DD>
---

# New Site

> **About this file.** This is your site's brand document. It travels with the site bundle and is publicly fetchable at `/resources/brand.md` on your live domain. Fill in every `<placeholder>`, replace this note, and bump `last_updated`.
>
> Visual values below mirror `config.json`. If you change colors or fonts there, change them here too.

## Goal

<One paragraph: what this fund exists to do, what success looks like, what's distinctive about it.>

**What it isn't:**

- <bullet list — explicit scope boundaries, optional but useful>

## Audience

This site has to speak credibly to <N> distinct visitors:

- **<Audience 1 (primary)>** — <one or two sentences: who they are, what they want, what action they take. Include the question they're really asking — e.g. "Am I eligible? What does this actually cost me? How do I start?" — and the CTA that answers it.>
- **<Audience 2>** — <who they are, what they want, what action they take here.>
- **<Audience 3>** — <…>
- **<Audience 4 — optional, delete if you don't have one>** — <…>

The tone has to land on all <N> without pandering to any one. <One sentence on what does the work — e.g. "Plain language, concrete numbers, and named partners do most of the work.">.

## Identity

- **Tagline:** Replace this with your tagline.
- **Mission:** <one sentence>
- **Tone:** <one sentence — be specific. e.g. "warm and direct, not corporate; speaks plainly to applicants under stress">
- **Logo:** <description, or `TODO: source from <stakeholder>`>
- **Support email:** <address or TODO>

## Visual style

| Token | Value | Usage |
|-------|-------|-------|
| Primary | `#0f172a` | Primary actions, headings, hero backgrounds |
| Accent | `#2563eb` | Secondary CTAs, links, highlights |
| Background | `#ffffff` | Page background |
| Foreground | `#0f172a` | Body copy |
| Muted | `#475569` | Secondary text, captions |
| Border | `#e2e8f0` | Dividers, card edges |

These values are the canonical source. They must match `config.json → theme.colors` exactly — the runtime pushes config values into CSS custom properties (`--site-color-*`) that the base stylesheet consumes. If you change one, change the other in the same commit.

**Typography:** System sans (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`) for both headings and body. Override in `config.json → theme.fonts`.

**Image folder layout (convention, not enforced):** `images/logo/`, `images/heroes/`, `images/icons/`, `images/partners/`. Organize by purpose so paths stay readable in markup and news front-matter.

**Photography / illustration:** <one or two lines on the visual world — leave this empty or delete the line if you don't have a defined style yet>

## Status / open questions

- TODO: fill in Goal, Audience, Identity, and Visual style overrides for this fund
- TODO: bump `status` to `live` once the doc and `config.json` are in sync
