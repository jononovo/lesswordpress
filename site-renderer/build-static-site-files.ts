import { pagePathOf } from "./markdown-pages/markdown-pages";
import { listNewsArticles } from "./news/news-articles";
import { renderNotFoundPage } from "./page-document/not-found-page";
import { cloudflareRedirectsFile, siteRedirectListRedirects, type StaticRedirect } from "./redirects/site-redirects";
import { renderSiteAddress, type RenderedSiteAddress } from "./render-site-address";
import { SHARED_SITE_ASSET_FILES } from "./site-assets/shared-site-assets";
import { openSiteToRender, type SiteToRender } from "./site-config";
import type { SiteFolder } from "./site-folder";

/** A published site's files: each file's path in the site, and its content. */
export type StaticSiteFiles = Map<string, string | Uint8Array>;

/**
 * Site folders whose files are public at the same address: `images/<file>`
 * at `/images/<file>`, `downloads/<file>` at `/downloads/<file>`.
 */
export const PUBLIC_SITE_FOLDERS = ["images", "downloads"];

/** Is the file in one of the public folders, which the published site serves as they are? */
export function isPublicSiteFilePath(filePath: string): boolean {
  return PUBLIC_SITE_FOLDERS.some((folder) => filePath.startsWith(`${folder}/`));
}

/** What a build needs besides the site folder. */
interface StaticSitePublishSettings {
  /** The install's Cloudflare Turnstile site key, which forms show their spam check with. */
  turnstileSiteKey?: string;
}

/**
 * Every file a static host serves for a site folder, so the site looks and
 * works as it does on hosted LessWordPress: the files the renderer draws
 * (`renderStaticSiteFiles`), and the site's `images/` and `downloads/` at
 * the same addresses, read from the folder.
 */
export async function buildStaticSiteFiles(siteFolder: SiteFolder, publishSettings: StaticSitePublishSettings = {}): Promise<StaticSiteFiles> {
  const files = await renderStaticSiteFiles(siteFolder, publishSettings);
  for (const folder of PUBLIC_SITE_FOLDERS) {
    for (const path of await siteFolder.listFilePaths(folder)) {
      const content = await siteFolder.readBinaryFile(path);
      if (content) files.set(path, content);
    }
  }
  return files;
}

/**
 * The files of a built site that the renderer draws. It never reads the
 * public folders, so the builder app can publish a version without
 * downloading its images and downloads:
 *
 * - a page for each address the site has content at: `index.html` for the
 *   home page, `<path>.html` for the others (`about.html`,
 *   `news/<slug>.html`, `<slug>.html` for articles at the site root);
 * - `404.html` for every other address;
 * - `_redirects` (Cloudflare's format) for the site's redirect list and
 *   the `/news/<slug>` forwards of articles at the site root;
 * - the shared stylesheets and scripts, under `shared-assets/`.
 */
export async function renderStaticSiteFiles(siteFolder: SiteFolder, publishSettings: StaticSitePublishSettings = {}): Promise<StaticSiteFiles> {
  const site = await openSiteToRender(siteFolder, publishSettings.turnstileSiteKey);
  const files: StaticSiteFiles = new Map();

  const renderedAddresses = new Map<string, Promise<RenderedSiteAddress>>();
  const renderAddress = (address: string): Promise<RenderedSiteAddress> => {
    let rendered = renderedAddresses.get(address);
    if (!rendered) {
      rendered = renderSiteAddress(site, address);
      renderedAddresses.set(address, rendered);
    }
    return rendered;
  };

  const articleForwards: StaticRedirect[] = [];
  for (const address of await listSiteAddresses(site)) {
    const rendered = await renderAddress(address);
    if (rendered.kind === "page") files.set(pageFilePath(address), rendered.documentHtml);
    if (rendered.kind === "article-forward") articleForwards.push({ from: address, to: rendered.location, status: 307 });
  }
  files.set("404.html", renderNotFoundPage(site));

  const redirectList = await siteRedirectListRedirects(site.config?.redirects, async (address) => {
    const rendered = await renderAddress(address);
    return rendered.kind === "nothing" && rendered.redirectListApplies;
  });
  const redirects = [...articleForwards, ...redirectList];
  if (redirects.length > 0) files.set("_redirects", cloudflareRedirectsFile(redirects));

  for (const [path, content] of Object.entries(SHARED_SITE_ASSET_FILES)) files.set(path, content);
  return files;
}

/**
 * Every address the site may have content at: the home page, the news
 * index, each page file's address and each article's. The download's
 * offline viewer draws them too.
 */
export async function listSiteAddresses(site: SiteToRender): Promise<string[]> {
  const addresses = new Set(["/", "/news"]);
  for (const path of await site.folder.listFilePaths("pages")) {
    const pageFile = /^pages\/(.+)\.(?:html|md)$/.exec(path);
    if (!pageFile) continue;
    const pagePath = pagePathOf(pageFile[1]!);
    if (pagePath === "news" || pagePath.startsWith("news/")) continue;
    addresses.add(pagePath === "index" ? "/" : `/${pagePath}`);
  }
  for (const article of await listNewsArticles(site)) {
    addresses.add(`/news/${article.slug}`);
    if (article.atSiteRoot) addresses.add(`/${article.slug}`);
  }
  return [...addresses];
}

/** The file a static host serves at a page's address: `/` → `index.html`, `/about` → `about.html`. */
function pageFilePath(address: string): string {
  return address === "/" ? "index.html" : `${address.slice(1)}.html`;
}
