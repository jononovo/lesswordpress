import type { SiteConfig } from "../site-config";

/**
 * A site's redirect list: `redirects` at the bottom of its `config.json`,
 * pairing an old address with a new one, either a site address or a full
 * URL:
 *
 *   "redirects": {
 *     "/5min": "https://app.codejika.org/student/code-panel?lessonId=…",
 *     "/old-page": "/new-page"
 *   }
 *
 * It applies only where no page or article has the address, so a redirect
 * never hides real content. A trailing slash on either side doesn't
 * matter: `/5min/` matches `/5min`.
 */

/** A redirect a static host answers before looking for a file. */
export interface StaticRedirect {
  from: string;
  to: string;
  /** 308 for the site's redirect list, 307 for an article's `/news/<slug>` forward, as hosted answers. */
  status: 307 | 308;
}

/** Where the list sends `address`, or null when it has no usable entry for it. */
export function findRedirectTarget(redirects: SiteConfig["redirects"], address: string): string | null {
  if (!redirects) return null;
  const wanted = withoutTrailingSlash(address);
  for (const [from, to] of Object.entries(redirects)) {
    if (withoutTrailingSlash(from) !== wanted) continue;
    // A site address (`/new-page`) or an http(s) URL; anything else,
    // including protocol-relative `//host`, is ignored.
    return typeof to === "string" && /^(\/(?!\/)|https?:\/\/)/i.test(to) ? to : null;
  }
  return null;
}

/**
 * The site's redirect list as static redirects, in the list's order:
 * the first entry for an address wins. An entry is left out where the
 * site has content (`redirectListApplies` says false), because a static
 * host follows its redirects before it looks for a page.
 */
export async function siteRedirectListRedirects(
  redirects: SiteConfig["redirects"],
  redirectListApplies: (address: string) => Promise<boolean>,
): Promise<StaticRedirect[]> {
  const addresses = new Set(
    Object.keys(redirects ?? {})
      .map(withoutTrailingSlash)
      .filter((from) => from.startsWith("/")),
  );
  const staticRedirects: StaticRedirect[] = [];
  for (const address of addresses) {
    const target = findRedirectTarget(redirects, address);
    if (target && (await redirectListApplies(address))) staticRedirects.push({ from: address, to: target, status: 308 });
  }
  return staticRedirects;
}

/**
 * Cloudflare's `_redirects` file: one `from to status` line per redirect,
 * and one for the address with a trailing slash, so it doesn't matter
 * there either. Spaces separate a line's parts, so a space in an address
 * is written `%20`; Cloudflare matches addresses decoded.
 */
export function cloudflareRedirectsFile(redirects: StaticRedirect[]): string {
  const lines: string[] = [];
  for (const redirect of redirects) {
    const from = withoutWhitespace(redirect.from);
    const to = withoutWhitespace(redirect.to);
    lines.push(`${from} ${to} ${redirect.status}`);
    if (from !== "/") lines.push(`${from}/ ${to} ${redirect.status}`);
  }
  return lines.join("\n") + "\n";
}

function withoutWhitespace(address: string): string {
  return address.replace(/\s/g, (whitespace) => encodeURIComponent(whitespace));
}

function withoutTrailingSlash(address: string): string {
  return address.length > 1 ? address.replace(/\/+$/, "") : address;
}
