---
name: lesswordpress-setup
description: Put LessWordPress on the owner's Cloudflare account and publish sites with its CLI. Covers what to ask the owner for, the one-time setup, checking a site on this computer, preview links, going live, domains, form emails and the spam check. Use when the owner wants a site online, an update published, a domain attached or form emails turned on. Building the site's files is in skills/SITE.md.
---

# Setting up LessWordPress and publishing sites

LessWordPress runs on the owner's own Cloudflare account, on the free plan. Each site is published as plain files on its own Worker, so visits cost nothing; a small script on the same Worker takes form posts and saves them in a D1 database.

You do the setup from this repo. A few steps need the owner in Cloudflare's dashboard: ask for those first, in one message.

## 1. Ask the owner

1. **A Cloudflare account** (free): https://dash.cloudflare.com/sign-up.
2. **A workers.dev subdomain**: in the dashboard, open **Workers & Pages** once and pick one. Every site gets a free address and preview links on it.
3. **An API token**: **My Profile › API Tokens › Create Token**, start from the **Edit Cloudflare Workers** template, then add:
   - Account › **D1** › Edit;
   - Zone › **Zone** › Read and Zone › **DNS** › Edit, for the zones the sites will use;
   - optional: Account › **Turnstile** › Edit, if you'll create the spam check widget for them.
   They send you the token and their **account ID** (shown on the account's home page).
4. **A domain**, if the site has one: **Add a domain** in the dashboard, then change the nameservers at the registrar to the two Cloudflare shows (or buy the domain from Cloudflare). Leave its existing mail records as they are.
5. **Form emails**, if wanted:
   - **Email Service › Email Sending › Onboard domain** for the domain the emails come from. Cloudflare adds its records; the domain's own mail keeps working.
   - Each address that should receive form emails must be verified: Cloudflare emails it a link to click. On the free plan, only verified addresses receive them.

If a later step fails with a permission error, ask the owner to add the permission the error names to the token.

## 2. One-time setup

```sh
git clone https://github.com/jononovo/lesswordpress.git
cd lesswordpress
npm install
npm run build
cp .env.example .env
```

Fill in `.env`: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `LESSWORDPRESS_IP_HASH_SALT` (any long random text, e.g. from `openssl rand -hex 32`). Wrangler reads the same file.

Create the database form submissions go to, and its tables:

```sh
npx wrangler d1 create lesswordpress
npx wrangler d1 migrations apply lesswordpress --remote --config published-site-worker/wrangler.jsonc
```

Publishing finds the database by its name, so `.env` doesn't need its id.

For the spam check (recommended once a site has a form): create a Turnstile widget (**Turnstile › Add widget** in the dashboard, mode **Managed**, the site's domains listed), then put its keys in `.env` as `LESSWORDPRESS_TURNSTILE_SITE_KEY` and `LESSWORDPRESS_TURNSTILE_SECRET_KEY`.

For form emails: set `LESSWORDPRESS_FORM_NOTIFICATION_FROM` (an address on the onboarded domain) and `LESSWORDPRESS_FORM_NOTIFICATION_TO` (a verified address). Optional: `LESSWORDPRESS_FORM_NOTIFICATION_SUBJECT`, where `{siteName}` and `{formType}` are filled in.

## 3. Check a site on this computer

```sh
npm run lesswordpress -- serve <site folder>
```

This builds the site and runs it at http://localhost:8787 the way Cloudflare will: same pages, redirects, 404 page and forms, with submissions saved in a local copy of the database. Open the pages, try the forms, take screenshots. Stop it with Ctrl+C.

Check a few things before publishing:

- every page and article answers 200, and old addresses redirect;
- no page shows a "missing module" or "missing section" warning;
- forms send and show their thank-you note.

## 4. Preview, then publish

```sh
npm run lesswordpress -- preview <site folder>
npm run lesswordpress -- publish <site folder>
```

- **preview** uploads the site as a new version and prints its preview link. The live site doesn't change. Send the owner the link.
- **publish** uploads it and makes it live.
- Only files that changed are uploaded, so a second run is quick.
- A site's first upload is live straight away at its workers.dev address, since there was nothing live before.
- The site's Worker is named `lesswordpress-site-<id>`, from `id` in its `config.json`.
- To go back to an earlier version: `npx wrangler rollback --name lesswordpress-site-<id>`, or **Workers & Pages › the site › Deployments** in the dashboard.

## 5. Attach a domain

```sh
npm run lesswordpress -- publish <site folder> --domain example.org
```

The domain's zone must be on the owner's account (step 1.4). Cloudflare adds the DNS record and certificate; it can take a few minutes to answer. Attach `www.example.org` the same way if the site should answer there too. Once a site has a domain, publishing adds a `sitemap.xml` for it.

## 6. Read form submissions

Submissions are in the `submissions` table:

```sh
npx wrangler d1 execute lesswordpress --remote --command "SELECT created_at, form_type, contact_email, payload FROM submissions ORDER BY created_at DESC LIMIT 20"
```

`created_at` is in milliseconds since 1970.

## When something fails

- **"…isn't set. Add it to .env"**: fill in that line of `.env`.
- **"The D1 database … doesn't exist yet"**: run the two database commands in step 2.
- **Permission errors from Cloudflare**: the token needs the permission named in the error.
- **No preview link**: the account has no workers.dev subdomain yet (step 1.2).
- **The site id is refused**: `id` in `config.json` must be lowercase letters and digits joined by single dashes, at most 30 characters.
- **After pulling a newer LessWordPress**: run `npm install`, `npm run build`, and the migrations command from step 2 again.
