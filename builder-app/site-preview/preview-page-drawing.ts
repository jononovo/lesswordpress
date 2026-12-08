import { renderNotFoundPage } from "../../site-renderer/page-document/not-found-page";
import { findRedirectTarget } from "../../site-renderer/redirects/site-redirects";
import { renderSiteAddress } from "../../site-renderer/render-site-address";
import { openSiteToRender, type SiteToRender } from "../../site-renderer/site-config";
import type { SiteFolder } from "../../site-renderer/site-folder";
import { resolvePageReference } from "./preview-addresses";
import { addPreviewNavigationScript } from "./preview-navigation-script";
import { inlinePreviewPageFiles, type FileAddressOutsidePage } from "./preview-page-files";

type DrawnPreviewPage =
  /** The page shown, and the address it's at once forwards and redirects are followed. */
  | { kind: "page"; address: string; documentHtml: string }
  /** The site's redirect list sends the address to another site. */
  | { kind: "elsewhere"; url: string };

/** What the published site answers at an address, once forwards and redirects are followed. */
export type SiteAddressAnswer =
  /** A page as the renderer draws it, and the address it's at. */
  | { kind: "page"; address: string; documentHtml: string }
  /** Nothing, so the 404 page, at the address where following stopped. */
  | { kind: "nothing"; address: string }
  /** The site's redirect list sends the address to another site. */
  | { kind: "elsewhere"; url: string };

/** How many forwards and redirects one address may lead through, so a loop in the redirect list ends. */
const MAX_PREVIEW_FORWARDS = 10;

/**
 * The page the published site answers at an address (`answerSiteAddress`),
 * drawn from the site folder with the renderer, or the 404 page where it
 * answers nothing. The page carries its own files and sends its link clicks
 * to the builder.
 */
export async function drawPreviewPage(
  siteFolder: SiteFolder,
  address: string,
  { turnstileSiteKey, followRedirectElsewhere }: { turnstileSiteKey: string | undefined; followRedirectElsewhere: boolean },
): Promise<DrawnPreviewPage> {
  const site = await openSiteToRender(siteFolder, turnstileSiteKey);
  const siteAddressAnswer = await answerSiteAddress(site, address, followRedirectElsewhere);
  if (siteAddressAnswer.kind === "elsewhere") return siteAddressAnswer;
  const documentHtml = siteAddressAnswer.kind === "page" ? siteAddressAnswer.documentHtml : renderNotFoundPage(site);
  const page = await preparePreviewPage(documentHtml, siteAddressAnswer.address, siteFolder);
  return { kind: "page", address: siteAddressAnswer.address, documentHtml: previewPageHtml(page) };
}

/**
 * What the published site answers at an address, by the renderer: an
 * article's `/news/<slug>` forward and the site's redirect list lead on,
 * as the published site's redirects do. A redirect to another site is
 * followed only for a clicked link (`followRedirectElsewhere`); otherwise
 * the address has nothing, as nothing on the site is there.
 */
export async function answerSiteAddress(site: SiteToRender, address: string, followRedirectElsewhere: boolean): Promise<SiteAddressAnswer> {
  let pageAddress = address;
  for (let forwards = 0; forwards < MAX_PREVIEW_FORWARDS; forwards++) {
    const rendered = await renderSiteAddress(site, pageAddress);
    if (rendered.kind === "page") return { kind: "page", address: pageAddress, documentHtml: rendered.documentHtml };
    const nextAddress = rendered.kind === "article-forward" ? rendered.location : rendered.redirectListApplies ? findRedirectTarget(site.config?.redirects, pageAddress) : null;
    const nextReference = nextAddress === null ? null : resolvePageReference(nextAddress, pageAddress);
    if (!nextReference) break;
    if ("url" in nextReference) {
      if (followRedirectElsewhere) return { kind: "elsewhere", url: nextReference.url.href };
      break;
    }
    pageAddress = nextReference.sitePath;
  }
  return { kind: "nothing", address: pageAddress };
}

/**
 * A page the renderer drew, as a preview shows it: its files in it (or,
 * given `fileAddressOutsidePage`, loaded from there) and the navigation
 * script first in its head, so its links work from the start.
 */
export async function preparePreviewPage(
  documentHtml: string,
  pageAddress: string,
  siteFolder: SiteFolder,
  fileAddressOutsidePage?: FileAddressOutsidePage,
): Promise<Document> {
  const page = new DOMParser().parseFromString(documentHtml, "text/html");
  await inlinePreviewPageFiles(page, pageAddress, siteFolder, fileAddressOutsidePage);
  addPreviewNavigationScript(page);
  return page;
}

/** A prepared preview page as one HTML document. */
export function previewPageHtml(page: Document): string {
  return `<!DOCTYPE html>\n${page.documentElement.outerHTML}`;
}
