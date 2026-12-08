import { renderNotFoundPage } from "../../site-renderer/page-document/not-found-page";
import { findRedirectTarget } from "../../site-renderer/redirects/site-redirects";
import { renderSiteAddress } from "../../site-renderer/render-site-address";
import { openSiteToRender } from "../../site-renderer/site-config";
import type { SiteFolder } from "../../site-renderer/site-folder";
import { resolvePageReference } from "./preview-addresses";
import { addPreviewNavigationScript } from "./preview-navigation-script";
import { inlinePreviewPageFiles } from "./preview-page-files";

type DrawnPreviewPage =
  /** The page shown, and the address it's at once forwards and redirects are followed. */
  | { kind: "page"; address: string; documentHtml: string }
  /** The site's redirect list sends the address to another site. */
  | { kind: "elsewhere"; url: string };

/** How many forwards and redirects one address may lead through, so a loop in the redirect list ends. */
const MAX_PREVIEW_FORWARDS = 10;

/**
 * The page the published site answers at an address, drawn from the site
 * folder with the renderer: an article's `/news/<slug>` forward and the
 * site's redirect list lead on, as the published site's redirects do, and
 * an address with nothing gets the 404 page. The page carries its own
 * files and sends its link clicks to the builder. A redirect to another
 * site is followed only for a clicked link (`followRedirectElsewhere`);
 * otherwise the address shows the 404 page, as nothing on the site is there.
 */
export async function drawPreviewPage(
  siteFolder: SiteFolder,
  address: string,
  { turnstileSiteKey, followRedirectElsewhere }: { turnstileSiteKey: string | undefined; followRedirectElsewhere: boolean },
): Promise<DrawnPreviewPage> {
  const site = await openSiteToRender(siteFolder, turnstileSiteKey);
  let pageAddress = address;
  for (let forwards = 0; forwards < MAX_PREVIEW_FORWARDS; forwards++) {
    const rendered = await renderSiteAddress(site, pageAddress);
    if (rendered.kind === "page") return { kind: "page", address: pageAddress, documentHtml: await previewPageDocument(rendered.documentHtml, pageAddress, siteFolder) };
    const nextAddress = rendered.kind === "article-forward" ? rendered.location : rendered.redirectListApplies ? findRedirectTarget(site.config?.redirects, pageAddress) : null;
    const nextReference = nextAddress === null ? null : resolvePageReference(nextAddress, pageAddress);
    if (!nextReference) break;
    if ("url" in nextReference) {
      if (followRedirectElsewhere) return { kind: "elsewhere", url: nextReference.url.href };
      break;
    }
    pageAddress = nextReference.sitePath;
  }
  return { kind: "page", address: pageAddress, documentHtml: await previewPageDocument(renderNotFoundPage(site), pageAddress, siteFolder) };
}

async function previewPageDocument(documentHtml: string, pageAddress: string, siteFolder: SiteFolder): Promise<string> {
  const page = new DOMParser().parseFromString(documentHtml, "text/html");
  await inlinePreviewPageFiles(page, pageAddress, siteFolder);
  addPreviewNavigationScript(page);
  return `<!DOCTYPE html>\n${page.documentElement.outerHTML}`;
}
