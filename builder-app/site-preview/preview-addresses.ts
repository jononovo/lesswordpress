import { PUBLIC_SITE_FOLDERS } from "../../site-renderer/build-static-site-files";
import { pagePathOf } from "../../site-renderer/markdown-pages/markdown-pages";

/**
 * The origin the preview resolves a page's links and files against: the
 * site's own addresses, on a host that never answers, so a site address
 * stays apart from addresses on other sites.
 */
const PREVIEW_SITE_ORIGIN = "https://site.invalid";

/** Protocols the builder opens in a new tab when a page's link uses them. */
const PROTOCOLS_OPENED_ELSEWHERE = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * The address the preview opens for a file, as hosted's `previewRouteFor`
 * picks it: a page's own address, a news article's `/news/<slug>`, and the
 * home page for anything that isn't a page, such as `styles.css` or
 * `config.json`.
 */
export function previewAddressForFile(filePath: string): string {
  const newsArticleSlug = /^pages\/news\/(.+)\.md$/.exec(filePath)?.[1];
  if (newsArticleSlug) return `/news/${newsArticleSlug}`;
  const pageFile = /^pages\/(.+)\.(?:html|md)$/.exec(filePath)?.[1];
  if (!pageFile) return "/";
  const pagePath = pagePathOf(pageFile);
  return pagePath === "index" ? "/" : `/${pagePath}`;
}

/**
 * Where a page's link or file reference points, resolved against the
 * page's address as the published site's browser resolves it: a path on
 * the site itself, decoded (`/images/my photo.jpg`), or a URL elsewhere.
 * Null when the browser couldn't follow it either.
 */
export function resolvePageReference(reference: string, pageAddress: string): { sitePath: string } | { url: URL } | null {
  try {
    const resolvedUrl = new URL(reference, PREVIEW_SITE_ORIGIN + pageAddress);
    return resolvedUrl.origin === PREVIEW_SITE_ORIGIN ? { sitePath: decodeURIComponent(resolvedUrl.pathname) } : { url: resolvedUrl };
  } catch {
    return null;
  }
}

/** The site file the published site serves at a path, from its public folders: `/images/logo.png` → `images/logo.png`. */
export function publicSiteFilePathAt(sitePath: string): string | null {
  const filePath = sitePath.slice(1);
  return PUBLIC_SITE_FOLDERS.some((folder) => filePath.startsWith(`${folder}/`)) ? filePath : null;
}

type PreviewLinkTarget =
  | { kind: "site-page"; address: string }
  | { kind: "site-file"; filePath: string }
  | { kind: "elsewhere"; url: string };

/**
 * Where a link clicked in the preview leads: another address on the site,
 * which the preview draws; a site file such as a download; or another
 * site. Null for a link the builder doesn't follow, such as `javascript:`.
 */
export function previewLinkTarget(href: string, pageAddress: string): PreviewLinkTarget | null {
  const linkReference = resolvePageReference(href, pageAddress);
  if (!linkReference) return null;
  if ("url" in linkReference) {
    return PROTOCOLS_OPENED_ELSEWHERE.has(linkReference.url.protocol) ? { kind: "elsewhere", url: linkReference.url.href } : null;
  }
  const filePath = publicSiteFilePathAt(linkReference.sitePath);
  return filePath ? { kind: "site-file", filePath } : { kind: "site-page", address: linkReference.sitePath };
}
