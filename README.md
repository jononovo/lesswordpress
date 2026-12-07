# LessWordPress

Migrate and host your site for free. WordPress sucks! Most sites don't need it. No updates. No plugins.

LessWordPress runs on your own Cloudflare account, on the free plan. Each site is published as plain files on its own Worker, so visits are free and unlimited, and form messages are saved in your own database. Your AI agent can set it all up.

> **Status:** sites can be built, checked on your computer and published with the `lesswordpress` command. The builder (a web app for your team, with an AI assistant) is under construction.

## Get a site online

Hand your AI agent these two files and your Cloudflare account:

- [`skills/SETUP.md`](skills/SETUP.md): the one-time setup, checking a site locally, preview links, publishing, domains and form emails.
- [`skills/SITE.md`](skills/SITE.md): building or changing a site's files.

`site-templates/default/` is a starting site. The [docs](docs/pages/index.md) explain how a site is put together; they are themselves a LessWordPress site.

## Commands

Needs Node.js 22.12 or later.

```sh
npm install
npm run build                                       # after installing or updating
npm run lesswordpress -- serve <site folder>        # run a site on this computer
npm run lesswordpress -- preview <site folder>      # upload a version, get its preview link
npm run lesswordpress -- publish <site folder>      # upload and make it live
```

`preview` and `publish` read their settings from `.env`; see [`.env.example`](.env.example).

## Develop LessWordPress

```sh
npm run dev        # the builder app and its Worker at http://localhost:5173
npm test
npm run typecheck
npm run build
```

## Licence

MIT. See [LICENSE](LICENSE).
