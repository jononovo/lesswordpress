import type { SiteToRender } from "../site-config";

/**
 * A Google tag id (`G-…`, `AW-…`, `GT-…`). Ids go into an inline script,
 * so anything else in `config.json` is left out.
 */
const GOOGLE_TAG_ID_RE = /^[A-Za-z0-9-]+$/;

/**
 * The Google tag for `tracking.gaId` and `tracking.gtagIds` in
 * `config.json`: gtag.js loads once and `config`s every id, so the same
 * scripts cover Google Analytics, Google Ads (`AW-…`) and a generic Google
 * tag (`GT-…`). Nothing when the site has no ids.
 */
export function googleTagScriptsHtml(site: SiteToRender): string {
  const tracking = site.config?.tracking;
  const ids = Array.from(
    new Set(
      [tracking?.gaId, ...(tracking?.gtagIds ?? [])]
        .map((id) => (typeof id === "string" ? id.trim() : undefined))
        .filter((id): id is string => id !== undefined && GOOGLE_TAG_ID_RE.test(id)),
    ),
  );
  if (ids.length === 0) return "";
  return (
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${ids[0]}"></script>\n` +
    `<script id="ga-init">window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
${ids.map((id) => `gtag('config', '${id}');`).join("\n")}</script>`
  );
}
