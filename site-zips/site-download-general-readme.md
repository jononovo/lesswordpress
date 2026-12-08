# Site export bundle

This zip is a portable export of one site from a LessWordPress builder.

## What's in here

```
<site-id>-<version>/
├── _general/              ← shared tooling, not part of your site
│   ├── README.md          ← you are here
│   ├── index.html         ← double-click to view the site offline
│   ├── viewer.js          ← tiny browser script that shows the pages and follows their links
│   ├── data.js            ← your site's pages, drawn by LessWordPress when you downloaded the zip
│   ├── shared-assets/     ← the shared stylesheets every site uses
│   └── skills/
│       └── SITE.md        ← agent skill: hand it to an AI agent before it edits the site
└── <site-id>/             ← your site's content (byte-identical to the builder's)
    ├── config.json        ← brand config (colors, fonts, identity)
    ├── header.html        ← site header fragment
    ├── footer.html        ← site footer fragment
    ├── styles.css         ← brand overrides on top of the baseline (optional)
    ├── pages/             ← one file per page
    │   └── index.html
    └── images/            ← image assets (optional)
        └── …
```

## The two folders, in plain terms

- **`<site-id>/`** is *your* site. Everything in there mirrors what the builder keeps exactly. You can edit these files, commit them to your own git, or hand them to another tool. If you upload this zip or this folder back to the builder, only this folder is read — see "Upload it again" below.

- **`_general/`** is *tooling that travels with the bundle*: a viewer that shows the site on any computer with zero setup, the shared stylesheets its pages use, this README and the agent skill. Nothing in `_general/` belongs to your site — the builder ignores it on upload.

## View offline

Just **double-click `_general/index.html`**. It opens in your default browser and shows the site's pages as they look online, modules included.

- No installs. No Node, no Python, no terminal.
- Works in Chrome and Edge directly from `file://`.
- Move between pages by clicking links in the site, or by changing the URL hash (e.g. `…/index.html#about`).

## Upload it again

Uploading this bundle to the builder gives back the same site:

- **Versions → Upload zip** makes the zip the site's live version.
- **Add new site → Import** makes a new site from the zip, or from this folder once unzipped.

The builder:

- detects the master folder structure and treats `<site-id>/` as the upload root
- ignores the `_general/` folder
- writes the site files back byte-for-byte

So you can safely use this zip as both an offline preview and a backup.

## Caveats

- Forms don't send in the offline view: there's no server behind it.
- Images and downloads are read from the site folder next to `_general/`. A bundle downloaded without Images shows its pages without them.
- `data.js` is a snapshot of your site's pages made at download time. Editing files in the site folder won't be reflected in the viewer unless you download again. The site folder remains the source of truth for upload either way.
