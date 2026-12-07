# LessWordPress Docs — brand

**Who it's for:** people building a LessWordPress site and publishing it on their own Cloudflare account, and the AI agents working for them. Most are not developers.

**Voice:** plain and direct. Short sentences, file and setting names in code, no marketing language. Say what happens, then which file to change.

**Look:** the LessWordPress identity. Near-black (`#171717`) header and text on white, with an amber lightning bolt (`#f59e0b`) as the mark and a darker amber (`#b45309`) for links, dark enough to read on white. System fonts only, so pages load fast.

**Structure:** every page is a markdown file under `pages/`, one folder per section. `config.json` draws them all in `page-templates/docs.html`, whose `docs-menu` module builds the left-hand menu from the folders. A folder's `index.md` titles its section; `order` in the front matter sets the place in the menu.
