import { inlineStyleAttribute } from "../html-writing";
import type { SiteConfig, SiteToRender } from "../site-config";
import { SHARED_BASE_STYLESHEET_URL, SHARED_NEWS_STYLESHEET_URL } from "../site-assets/shared-site-assets";
import { renderSiteHtml } from "../site-html/render-site-html";
import { VIDEO_POPUP_DIALOG_HTML } from "../video/video-popup-dialog";

/**
 * The site shell around every page, as hosted LessWordPress draws it:
 *
 *   <div class="site-shell" style="--site-…">   theme variables from config.json
 *     <link> styles.base.css, <link> news.css    the shared stylesheets
 *     <style> styles.css                         the site's own styles, which win
 *     header.html
 *     <main class="site-main"> the page </main>
 *     footer.html
 *     <dialog>                                   the popup for video links
 *   </div>
 *
 * `header.html` and `footer.html` go through the same renderer as pages, so
 * modules and sections work in them too.
 */
export async function renderSiteShell(site: SiteToRender, pageHtml: string): Promise<string> {
  const [siteStylesheet, headerHtml, footerHtml] = await Promise.all([
    site.folder.readTextFile("styles.css"),
    site.folder.readTextFile("header.html"),
    site.folder.readTextFile("footer.html"),
  ]);
  const header = headerHtml ? await renderSiteHtml(site, headerHtml, "_header") : "";
  const footer = footerHtml ? await renderSiteHtml(site, footerHtml, "_footer") : "";
  return (
    `<div class="site-shell"${inlineStyleAttribute(siteThemeVariables(site.config))}>` +
    `<link rel="stylesheet" href="${SHARED_BASE_STYLESHEET_URL}" data-source="base">` +
    `<link rel="stylesheet" href="${SHARED_NEWS_STYLESHEET_URL}" data-source="news">` +
    (siteStylesheet ? `<style data-source="site">${siteStylesheet}</style>` : "") +
    header +
    `<main class="site-main">${pageHtml}</main>` +
    footer +
    VIDEO_POPUP_DIALOG_HTML +
    `</div>`
  );
}

/**
 * The site's theme as CSS custom properties on the shell: each colour,
 * font size and radius in `config.json` becomes a `--site-*` variable,
 * which the shared stylesheets and the site's `styles.css` use.
 */
function siteThemeVariables(config: SiteConfig | null): Record<string, string> {
  const variables: Record<string, string> = {};
  const set = (name: string, value: unknown) => {
    if (value !== null && value !== undefined && typeof value !== "boolean") variables[name] = String(value);
  };
  if (!config) return variables;

  for (const [key, value] of Object.entries(config.theme?.colors ?? {})) set(`--site-color-${kebabCase(key)}`, value);

  const heading = config.theme?.fonts?.heading;
  if (heading?.stack) set("--site-font-heading", heading.stack);
  for (const [key, value] of Object.entries(heading?.sizes ?? {})) set(`--site-font-size-${kebabCase(key)}`, value);

  const body = config.theme?.fonts?.body;
  if (body?.stack) set("--site-font-body", body.stack);
  for (const [key, value] of Object.entries(body?.sizes ?? {})) set(`--site-font-size-body-${kebabCase(key)}`, value);

  for (const [key, value] of Object.entries(config.theme?.radius ?? {})) set(`--site-radius-${kebabCase(key)}`, value);
  return variables;
}

function kebabCase(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}
