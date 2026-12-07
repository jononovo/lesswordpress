import type { SiteToRender } from "../site-config";
import { SITE_SCRIPT_URLS } from "../site-assets/shared-site-assets";
import { googleTagScriptsHtml } from "./google-tag";
import { htmlDocument } from "./html-document";
import { pageMetadataTagsHtml, pageTitleTagHtml, type PageHeadMetadata } from "./page-head-metadata";
import { renderSiteShell } from "./site-shell";

/**
 * A site page as a whole document: its head metadata, the site's Google
 * tag, the scripts behind carousels, video popups and forms, and the page
 * inside the site shell.
 */
export async function renderSitePageDocument(
  site: SiteToRender,
  metadata: PageHeadMetadata,
  pageHtml: string,
): Promise<string> {
  const headTags = [
    pageTitleTagHtml(metadata.title),
    pageMetadataTagsHtml(site, metadata),
    googleTagScriptsHtml(site),
    ...SITE_SCRIPT_URLS.map((url) => `<script type="module" src="${url}"></script>`),
  ];
  return htmlDocument(headTags.filter(Boolean).join("\n"), await renderSiteShell(site, pageHtml));
}
