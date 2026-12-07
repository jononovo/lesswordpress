/** Pages a static site serves that aren't pages of the site's own. */
const PAGE_FILES_LEFT_OUT_OF_SITEMAP = new Set(["404.html", "news_article_template.html"]);

/** sitemap.xml listing each page of a built site at its address on `siteOrigin` (e.g. "https://example.org"). */
export function createPublishedSiteSitemap(siteOrigin: string, staticSiteFilePaths: Iterable<string>): string {
  const pageAddresses = [...staticSiteFilePaths]
    .filter((sitePath) => sitePath.endsWith(".html") && !PAGE_FILES_LEFT_OUT_OF_SITEMAP.has(sitePath))
    .map((pageFilePath) => (pageFilePath === "index.html" ? "/" : `/${pageFilePath.slice(0, -".html".length)}`))
    .sort();
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pageAddresses.map((pageAddress) => `  <url><loc>${escapeXml(`${siteOrigin}${encodeURI(pageAddress)}`)}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
