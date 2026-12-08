---
name: lesswordpress-builder
description: Put the LessWordPress builder (the team's web app, with the Stitch AI assistant) on the owner's Cloudflare account, behind Cloudflare Access, with the owner as its first admin, and connect the CLI to it. Use when the owner wants the builder, or asks to add its sign-in, members, Stitch or the CLI's access. Publishing a site folder without the builder is in skills/SETUP.md.
---

# Setting up the LessWordPress builder

The builder is a web app for the owner's team: sites, files with a live preview, news, images, versions, submissions, members and the Stitch assistant. It runs as one Worker on the owner's Cloudflare account, keeps site files in R2 and records in D1, and publishes each site to its own Worker, as `skills/SETUP.md` does from the command line. People sign in with an email code through Cloudflare Access; only members get in.

Do the steps in order. Each ends with a check; stop and fix a failed check before going on.

## 1. Ask the owner

Everything in `skills/SETUP.md` step 1, plus:

1. **R2**: open **R2 Object Storage** in the dashboard once and complete its checkout (free tier; it may ask for a card).
2. **Zero Trust**: open **Zero Trust** once, pick a team name and the **Free** plan (it may ask for a card). The team name becomes `<team>.cloudflareaccess.com`.
3. **The setup token**, used once: **My Profile › API Tokens › Create Token**, from the **Edit Cloudflare Workers** template, adding:
   - Account › **D1** › Edit
   - Account › **Workers R2 Storage** › Edit
   - Account › **Access: Apps and Policies** › Edit
   - Account › **Access: Organizations, Identity Providers, and Groups** › Edit
   - Account › **Access: Service Tokens** › Edit
   - Zone › **Zone** › Read and Zone › **DNS** › Edit, for the sites' zones
4. **The runtime token**, which the builder keeps: **Create Token › Custom token**:
   - Account › **Workers Scripts** › Edit
   - Account › **D1** › Read
   - Account › **Access: Apps and Policies** › Edit
   - Zone › **Workers Routes** › Edit, Zone › **Zone** › Read and Zone › **DNS** › Edit, for the sites' zones
5. **Their email address**: the builder's first admin.

The setup token goes in `.env` as `CLOUDFLARE_API_TOKEN`, with `CLOUDFLARE_ACCOUNT_ID`; never in a chat. The owner can delete it after step 6.

## 2. Storage

```sh
npm install && npm run build
npx wrangler d1 create lesswordpress            # skip if skills/SETUP.md made it
npx wrangler d1 migrations apply lesswordpress --remote
npx wrangler r2 bucket create lesswordpress
```

Check: `npx wrangler d1 execute lesswordpress --remote --command "SELECT name FROM sqlite_master WHERE type = 'table'"` lists `users`, `sites` and `submissions`.

## 3. Deploy

```sh
npx wrangler deploy
```

It prints the builder's address, `https://lesswordpress-builder.<subdomain>.workers.dev`. Opening it now answers "Sign-in isn't set up": nothing is let in yet.

## 4. Sign-in with Cloudflare Access

With `A="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/access"` and the header `Authorization: Bearer $CLOUDFLARE_API_TOKEN` on each call:

1. **The team's domain**: `GET $A/organizations` → `result.auth_domain`.
2. **Email codes**: `GET $A/identity_providers`; if none has `"type": "onetimepin"`, `POST $A/identity_providers` with `{"name": "Email code", "type": "onetimepin", "config": {}}`. Keep its `id`.
3. **The members' policy**, which the builder keeps in step with its members: `POST $A/policies` with `{"name": "LessWordPress members", "decision": "allow", "include": [{"email": {"email": "<owner's email>"}}]}`. Keep its `id`.
4. **The application**: `POST $A/apps` with `{"name": "LessWordPress builder", "type": "self_hosted", "domain": "<builder's hostname>", "session_duration": "24h", "allowed_idps": ["<email code id>"], "auto_redirect_to_identity": true, "policies": [{"id": "<policy id>", "precedence": 1}]}`. Keep its `aud`.

## 5. The builder's secrets

Write them to a file outside the repo, store them, then delete the file:

```json
{
  "ACCESS_TEAM_DOMAIN": "<team>.cloudflareaccess.com",
  "ACCESS_APPLICATION_AUDIENCE": "<aud>",
  "ACCESS_POLICY_ID": "<policy id>",
  "CLOUDFLARE_ACCOUNT_ID": "<account id>",
  "CLOUDFLARE_API_TOKEN": "<the runtime token>",
  "IP_HASH_SALT": "<openssl rand -hex 32>"
}
```

```sh
npx wrangler secret bulk builder-secrets.json && rm builder-secrets.json
```

Add `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` for the spam check (`skills/SETUP.md` step 2 makes the widget), and `ANTHROPIC_API_KEY` only if the owner wants Stitch on Claude. Without it Stitch uses Workers AI, which needs no setup and is free up to 10,000 Neurons a day.

Then make the owner the first admin:

```sh
npx wrangler d1 execute lesswordpress --remote --command "INSERT INTO users (email, role, created_at, updated_at) VALUES ('<owner's email>', 'admin', unixepoch() * 1000, unixepoch() * 1000)"
```

Check: the owner opens the builder's address, gets an email code, and sees the Sites screen. Members they add in **Members** get the same sign-in; the builder adds their emails to the policy.

## 6. The CLI's access

1. **A service token**: `POST $A/service_tokens` with `{"name": "LessWordPress CLI"}`. Its `client_secret` is shown once.
2. **Let it in**: `POST $A/policies` with `{"name": "LessWordPress CLI", "decision": "non_identity", "include": [{"service_token": {"token_id": "<token's id>"}}]}`, then add that policy to the application with precedence 2 (`PUT $A/apps/<app id>` with both policies).
3. **Tell the builder who it is**: `npx wrangler secret put CLI_ACCESS_CLIENT_ID` (the token's `client_id`) and `CLI_MEMBER_EMAIL` (the member it acts as, normally the owner).
4. **Tell the CLI**: in `.env`, `LESSWORDPRESS_BUILDER_URL` (the builder's address), `LESSWORDPRESS_ACCESS_CLIENT_ID` and `LESSWORDPRESS_ACCESS_CLIENT_SECRET`.

Check: `npm run lesswordpress -- whoami` prints the member and their role. `npm run lesswordpress -- --help` lists every command.

## 7. The first site

Make it in the builder (**Add new site**: from the template, or **Import** a zip or folder) or with the CLI (`sites create`, `import`). For a WordPress site, follow `skills/WORDPRESS.md`. Then **Publish** and **Put online**, and connect the domain on the site's page (**Domains**). The domain's zone must be on the account.

Check: the site answers at its address and its domain, a test form arrives in **Submissions**, and a crawl of the old addresses answers 200 or a redirect.

## Updating

After pulling a newer LessWordPress: `npm install`, `npm run build`, `npx wrangler d1 migrations apply lesswordpress --remote`, `npx wrangler deploy`. The secrets stay.

## When something fails

- **"Sign-in isn't set up"** after step 5: a secret is missing; `npx wrangler secret list` shows which are set.
- **The email code arrives but the builder answers "isn't a member"**: the email isn't in `users` (step 5), or differs in spelling.
- **Permission errors from Cloudflare**: the token in use needs the permission the error names.
- **Publish fails**: the runtime token can't publish Workers, or the account has no workers.dev subdomain (`skills/SETUP.md` step 1.2).
- **Stitch says the day's free allowance is used**: Workers AI's 10,000 daily Neurons are spent; it's back after midnight UTC.
