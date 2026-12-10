---
name: lesswordpress-builder
description: Put the LessWordPress builder (the team's web app, with the Stitch AI assistant) on the owner's Cloudflare account, behind Cloudflare Access, with the owner as its first admin, and connect the CLI to it. Use when the owner wants the builder, or asks to add its sign-in, members, Stitch or the CLI's access. Publishing a site folder without the builder is in skills/SETUP.md.
---

# Setting up the LessWordPress builder

The builder is a web app for the owner's team: sites, files with a live preview, news, images, versions, submissions, members and the Stitch assistant. It runs as one Worker on the owner's Cloudflare account, keeps site files in R2 and records in D1, and publishes each site to its own Worker, as `skills/SETUP.md` does from the command line. People sign in with an email code through Cloudflare Access; only members get in.

Do the steps in order. Each ends with a check; stop and fix a failed check before going on.

## 1. Ask the owner

The owner does only what Cloudflare has no API for; you do the rest.

1. **Sign up** for a free Cloudflare account at https://dash.cloudflare.com/sign-up, and confirm the email.
2. **Turn on R2**: open **R2 Object Storage** in the dashboard and complete its checkout. It's free up to 10 GB, but needs a payment method (card, bank, PayPal, Apple Pay or Google Pay) and a billing address.
3. **Make the setup token**: open this link (pick the account if asked), click **Continue to summary**, then **Create Token**, and paste the token into `.env` as `CLOUDFLARE_API_TOKEN`, never in a chat:

   https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%22account_api_tokens%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&name=LessWordPress%20setup

   It can make any other token, so setup needs nothing more from the owner.

Ask, too, for the site's domain, if it has one.

## 2. Tokens and the account

With the header `Authorization: Bearer $CLOUDFLARE_API_TOKEN` on each call:

1. **The account and the owner**: `GET https://api.cloudflare.com/client/v4/accounts` gives the account's `id`. Put it in `.env` as `CLOUDFLARE_ACCOUNT_ID`, and set `C="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID"`. `GET $C/members` gives the owner's email (a new account has one member): the builder's first admin.
2. **Permission groups**: `GET $C/tokens/permission_groups` lists each group's `id` by `name`.
3. **A working token** for the rest of setup: `POST $C/tokens` with `{"name": "LessWordPress setup work", "policies": [{"effect": "allow", "resources": {"com.cloudflare.api.account.<account id>": "*"}, "permission_groups": [{"id": "…"}, …]}, {"effect": "allow", "resources": {"com.cloudflare.api.account.<account id>": {"com.cloudflare.api.account.zone.*": "*"}}, "permission_groups": [{"id": "…"}, …]}]}`. Account groups: Workers Scripts Write, Workers R2 Storage Write, D1 Write, Account Settings Read, Access: Apps and Policies Write, Access: Organizations, Identity Providers, and Groups Write, Access: Service Tokens Write, Turnstile Sites Write. Zone groups: Zone Write, DNS Write, Workers Routes Write. In `.env`, move the setup token to `CLOUDFLARE_SETUP_TOKEN`, for later changes that need a new permission, and put the working token's `value` in `CLOUDFLARE_API_TOKEN`: the rest of setup and later updates use it.
4. **The runtime token**, which the builder keeps: the same call, named "LessWordPress builder", with Workers Scripts Write, D1 Read and Access: Apps and Policies Write, and the zone groups Zone Read, DNS Write and Workers Routes Write. Keep its `value` for step 6.
5. **A workers.dev subdomain**, where the builder and each site get an address: `GET $C/workers/subdomain`; if there's none, `PUT` it with `{"subdomain": "<a name>"}`.
6. **The Zero Trust team**, for sign-in: `GET $C/access/organizations`; if there's none, `POST` it with `{"name": "<organization>", "auth_domain": "<team>.cloudflareaccess.com"}`. If Cloudflare refuses, the owner opens **Zero Trust** once and picks the **Free** plan.
7. **The spam check**, optional: `POST $C/challenges/widgets` with `{"name": "LessWordPress", "mode": "managed", "domains": ["<the sites' domains>"]}` gives the Turnstile `sitekey` and `secret` for step 6.
8. **The domain**, if the owner has one that isn't on the account: `POST https://api.cloudflare.com/client/v4/zones` with `{"name": "<domain>", "account": {"id": "<account id>"}}`. Give the owner the `name_servers` it returns, to set at their registrar. The domain is ready when `GET https://api.cloudflare.com/client/v4/zones/<zone id>` shows `"status": "active"`, which can take hours.

## 3. Storage

```sh
npm install && npm run build
npx wrangler d1 create lesswordpress            # skip if skills/SETUP.md made it
npx wrangler d1 migrations apply lesswordpress --remote
npx wrangler r2 bucket create lesswordpress
```

Check: `npx wrangler d1 execute lesswordpress --remote --command "SELECT name FROM sqlite_master WHERE type = 'table'"` lists `users`, `sites` and `submissions`.

## 4. Deploy

```sh
npx wrangler deploy
```

It prints the builder's address, `https://lesswordpress-builder.<subdomain>.workers.dev`. Opening it now answers "Sign-in isn't set up": nothing is let in yet.

## 5. Sign-in with Cloudflare Access

With `A="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/access"` and the header `Authorization: Bearer $CLOUDFLARE_API_TOKEN` on each call:

1. **The team's domain**: `GET $A/organizations` → `result.auth_domain`.
2. **Email codes**: `GET $A/identity_providers`; if none has `"type": "onetimepin"`, `POST $A/identity_providers` with `{"name": "Email code", "type": "onetimepin", "config": {}}`. Keep its `id`.
3. **The members' policy**, which the builder keeps in step with its members: `POST $A/policies` with `{"name": "LessWordPress members", "decision": "allow", "include": [{"email": {"email": "<owner's email>"}}]}`. Keep its `id`.
4. **The application**: `POST $A/apps` with `{"name": "LessWordPress builder", "type": "self_hosted", "domain": "<builder's hostname>", "session_duration": "24h", "allowed_idps": ["<email code id>"], "auto_redirect_to_identity": true, "policies": [{"id": "<policy id>", "precedence": 1}]}`. Keep its `aud`.

## 6. The builder's secrets

Write them to a file outside the repo, store them, then delete the file:

```json
{
  "ACCESS_TEAM_DOMAIN": "<team>.cloudflareaccess.com",
  "ACCESS_APPLICATION_AUDIENCE": "<aud>",
  "ACCESS_POLICY_ID": "<policy id>",
  "CLOUDFLARE_ACCOUNT_ID": "<account id>",
  "CLOUDFLARE_API_TOKEN": "<the runtime token, step 2.4>",
  "IP_HASH_SALT": "<openssl rand -hex 32>"
}
```

```sh
npx wrangler secret bulk builder-secrets.json && rm builder-secrets.json
```

Add `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` for the spam check (step 2.7), and `ANTHROPIC_API_KEY` only if the owner wants Stitch on Claude. Without it Stitch uses Workers AI, which needs no setup and is free up to 10,000 Neurons a day.

Then make the owner the first admin:

```sh
npx wrangler d1 execute lesswordpress --remote --command "INSERT INTO users (email, role, created_at, updated_at) VALUES ('<owner's email>', 'admin', unixepoch() * 1000, unixepoch() * 1000)"
```

Check: the owner opens the builder's address, gets an email code, and sees the Sites screen. Members they add in **Members** get the same sign-in; the builder adds their emails to the policy.

## 7. The CLI's access

1. **A service token**: `POST $A/service_tokens` with `{"name": "LessWordPress CLI"}`. Its `client_secret` is shown once.
2. **Let it in**: `POST $A/policies` with `{"name": "LessWordPress CLI", "decision": "non_identity", "include": [{"service_token": {"token_id": "<token's id>"}}]}`, then add that policy to the application with precedence 2 (`PUT $A/apps/<app id>` with both policies).
3. **Tell the builder who it is**: `npx wrangler secret put CLI_ACCESS_CLIENT_ID` (the token's `client_id`) and `CLI_MEMBER_EMAIL` (the member it acts as, normally the owner).
4. **Tell the CLI**: in `.env`, `LESSWORDPRESS_BUILDER_URL` (the builder's address), `LESSWORDPRESS_ACCESS_CLIENT_ID` and `LESSWORDPRESS_ACCESS_CLIENT_SECRET`.

Check: `npm run lesswordpress -- whoami` prints the member and their role. `npm run lesswordpress -- --help` lists every command.

## 8. The first site

Make it in the builder (**Add new site**: from the template, or **Import** a zip or folder) or with the CLI (`sites create`, `import`). For a WordPress site, follow `skills/WORDPRESS.md`. Then **Publish** and **Put online**, and connect the domain on the site's page (**Domains**). The domain must be active on the account (step 2.8).

Check: the site answers at its address and its domain, a test form arrives in **Submissions**, and a crawl of the old addresses answers 200 or a redirect.

## Updating

After pulling a newer LessWordPress: `npm install`, `npm run build`, `npx wrangler d1 migrations apply lesswordpress --remote`, `npx wrangler deploy`. The secrets stay.

## When something fails

- **"Sign-in isn't set up"** after step 6: a secret is missing; `npx wrangler secret list` shows which are set.
- **The email code arrives but the builder answers "isn't a member"**: the email isn't in `users` (step 6), or differs in spelling.
- **Permission errors from Cloudflare**: the token in use needs the permission the error names.
- **Publish fails**: the runtime token can't publish Workers, or the account has no workers.dev subdomain (step 2.5).
- **Stitch says the day's free allowance is used**: Workers AI's 10,000 daily Neurons are spent; it's back after midnight UTC.
