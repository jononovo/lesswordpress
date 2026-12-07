import { escapeHtml } from "../html-writing";
import { siteDisplayName, type SiteToRender } from "../site-config";

/**
 * A page's `<head>` metadata: what hosted LessWordPress's Next.js metadata
 * resolves from the site layout's defaults (`config.json`) and the page's
 * route.
 */
export interface PageHeadMetadata {
  title: string;
  /** Left out when null or empty. */
  description: string | null;
  /** Asks search engines not to list the page, as on the not-found page. */
  noindex: boolean;
}

/** The title of a page that names none: `meta.defaultTitle`, else the brand name, else the site's display name. */
export function siteDefaultTitle(site: SiteToRender): string {
  return site.config?.meta?.defaultTitle ?? site.config?.brand?.name ?? siteDisplayName(site);
}

/** The description of a page that gives none: `meta.defaultDescription`. */
export function siteDefaultDescription(site: SiteToRender): string | null {
  return site.config?.meta?.defaultDescription ?? null;
}

/**
 * A page's own title in the site's `meta.titleTemplate` (`%s · CodeJIKA`).
 * Hosted LessWordPress wraps every page's own title in it except the home
 * page's.
 */
export function titleInSiteTemplate(site: SiteToRender, title: string): string {
  const template = site.config?.meta?.titleTemplate;
  return template ? template.replace(/%s/g, title) : title;
}

export function pageTitleTagHtml(title: string): string {
  return `<title>${escapeHtml(title)}</title>`;
}

/**
 * The description, robots, Open Graph and Twitter tags and the favicon link,
 * in the order Next.js writes them. With an Open Graph image in
 * `meta.ogImage`, the page's title and description are shared too, and
 * Twitter gets a large-image card.
 */
export function pageMetadataTagsHtml(site: SiteToRender, metadata: PageHeadMetadata): string {
  const ogImage = site.config?.meta?.ogImage || null;
  const favicon = site.config?.brand?.logo?.favicon || null;
  const { title, description } = metadata;
  const tags: string[] = [];
  if (description) tags.push(`<meta name="description" content="${escapeHtml(description)}">`);
  if (metadata.noindex) tags.push(`<meta name="robots" content="noindex">`);
  if (ogImage) {
    tags.push(`<meta property="og:title" content="${escapeHtml(title)}">`);
    if (description) tags.push(`<meta property="og:description" content="${escapeHtml(description)}">`);
    tags.push(`<meta property="og:image" content="${escapeHtml(ogImage)}">`);
    tags.push(`<meta name="twitter:card" content="summary_large_image">`);
    tags.push(`<meta name="twitter:title" content="${escapeHtml(title)}">`);
    if (description) tags.push(`<meta name="twitter:description" content="${escapeHtml(description)}">`);
    tags.push(`<meta name="twitter:image" content="${escapeHtml(ogImage)}">`);
  }
  if (favicon) tags.push(`<link rel="icon" href="${escapeHtml(favicon)}">`);
  return tags.join("\n");
}
