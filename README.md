# LessWordPress

Migrate and host your site for free. WordPress sucks! Most sites don't need it. No updates. No plugins.

LessWordPress runs on your own Cloudflare account, on the free plan. Each site is published as plain files on its own Worker, so visits are free and unlimited, and form messages are saved in your own database. Your AI agent can set it all up.

Your team edits sites in the builder, a web app on your account with Stitch, an AI assistant. Or your agent works on a site's folder and publishes it with the `lesswordpress` command.

## Get a site online

Hand your AI agent your Cloudflare account and these files:

- [`skills/SETUP.md`](skills/SETUP.md): the one-time setup, checking a site locally, preview links, publishing, domains and form emails.
- [`skills/SITE.md`](skills/SITE.md): building or changing a site's files.

And, as needed:

- [`skills/BUILDER.md`](skills/BUILDER.md): putting the builder on the account, behind its email-code sign-in, and connecting the CLI to it.
- [`skills/WORDPRESS.md`](skills/WORDPRESS.md): moving a WordPress site so every old address still works.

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
