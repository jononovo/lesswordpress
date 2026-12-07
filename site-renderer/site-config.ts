import type { SiteFolder } from "./site-folder";

/**
 * A site's `config.json`: its brand atoms, head defaults, theme, tracking
 * and settings, the same file hosted LessWordPress reads.
 */
export interface FontDef {
  family?: string;
  stack: string;
  weights?: number[];
  sizes?: Record<string, string>;
}

export interface SiteConfig {
  id?: string;
  displayName?: string;
  brand?: {
    name?: string;
    tagline?: string;
    identityLine?: string | null;
    logo?: { primary?: string | null; favicon?: string | null };
    supportEmail?: string | null;
  };
  meta?: {
    defaultTitle?: string;
    titleTemplate?: string;
    defaultDescription?: string;
    ogImage?: string | null;
  };
  theme?: {
    colors?: Record<string, string>;
    fonts?: { heading?: FontDef; body?: FontDef };
    radius?: Record<string, string>;
  };
  tracking?: { gaId?: string | null; gtagIds?: string[] };
  news?: {
    /**
     * Serve articles at `/<slug>` instead of `/news/<slug>`. An article's
     * `at_site_root` front matter wins over this either way.
     */
    articlesAtSiteRoot?: boolean;
  };
  markdownPages?: {
    /**
     * Page template every markdown page is drawn in (`page-templates/<name>.html`),
     * unless its `page_template` front matter names another.
     */
    pageTemplate?: string;
  };
  /**
   * Old address → new site address (`/about`) or full URL. Applies only
   * where no page or article has the address. See `redirects/site-redirects.ts`.
   */
  redirects?: Record<string, string>;
}

/** The site being rendered: its folder and the `config.json` in it, read once. */
export interface SiteToRender {
  folder: SiteFolder;
  /** Null when the folder has no `config.json` or it isn't valid JSON. */
  config: SiteConfig | null;
  /** The install's Cloudflare Turnstile site key, which forms show their spam check with. Publish sets it. */
  turnstileSiteKey: string | undefined;
}

export async function openSiteToRender(folder: SiteFolder, turnstileSiteKey?: string): Promise<SiteToRender> {
  const raw = await folder.readTextFile("config.json");
  if (!raw) return { folder, config: null, turnstileSiteKey };
  try {
    return { folder, config: JSON.parse(raw) as SiteConfig, turnstileSiteKey };
  } catch {
    return { folder, config: null, turnstileSiteKey };
  }
}

/**
 * The site's id, sent with form submissions. Hosted LessWordPress uses
 * the id of the site's database record; `config.json` mirrors it.
 */
export function siteId(site: SiteToRender): string {
  return site.config?.id ?? "";
}

/**
 * The site's display name, which article and news titles end with. Hosted
 * LessWordPress takes it from the site's database record; `config.json`
 * mirrors it.
 */
export function siteDisplayName(site: SiteToRender): string {
  return site.config?.displayName ?? "";
}
