# LessWordPress

Migrate and host your site for free. WordPress sucks! Most sites don't need it. No updates. No plugins.

LessWordPress runs on your own Cloudflare account, on the free plan. Your AI agent sets it up with a skill file and a Cloudflare API token, and can move an existing WordPress site across.

> **Status:** under construction. The foundation is in place; nothing is usable yet.

## What it will do

- Publish each site as plain files on Cloudflare, so visits are free and unlimited.
- A builder for your team: pages, images, news, drafts and publishing, form submissions, members and roles.
- Sign-in with a code that Cloudflare emails you. No passwords.
- An AI assistant in the editor, on Cloudflare's free AI allowance.
- A CLI and skill files for AI agents.

## Develop locally

Needs Node.js 22.12 or later.

```sh
npm install
npm run dev        # the builder app and its Worker at http://localhost:5173
npm test
npm run typecheck
npm run build
```

## Licence

MIT. See [LICENSE](LICENSE).
