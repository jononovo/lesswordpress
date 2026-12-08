import { listSiteAddresses } from "../../site-renderer/build-static-site-files";
import { renderNotFoundPage } from "../../site-renderer/page-document/not-found-page";
import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import { openSiteToRender } from "../../site-renderer/site-config";
import type { SiteFolder } from "../../site-renderer/site-folder";
import type { ZippedFile } from "../../site-zips/site-download-zip";
import { previewLinkTarget } from "../site-preview/preview-addresses";
import { previewLinkHrefInScript } from "../site-preview/preview-navigation-script";
import { answerSiteAddress, preparePreviewPage, previewPageHtml, type SiteAddressAnswer } from "../site-preview/preview-page-drawing";
import type { ServedSiteFile } from "../site-preview/preview-page-files";
import offlineSiteViewerPageHtml from "./offline-site-viewer-page.html?raw";

/** Where a link on an offline page leads: another of the site's pages, by its address, or an address opened in a new tab, a file beside the viewer or another site. */
type OfflineLinkTarget = { page: string } | { open: string };

/** The site's pages as `data.js` holds them for `viewer.js`. */
export interface OfflineSitePages {
  /** Each page at its address: its document, and where each of its links leads, by the link's href as the page has it. */
  pagesByAddress: Record<string, { documentHtml: string; links: Record<string, OfflineLinkTarget> }>;
  /** The 404 page, for an address the site has nothing at. */
  notFoundDocumentHtml: string;
}

/** The global `data.js` sets, for `viewer.js`. */
const OFFLINE_SITE_PAGES_GLOBAL = "lesswordpressOfflineSitePages";

/**
 * The download's offline viewer, the files of its `_general/` folder, so
 * double-clicking `_general/index.html` in the unzipped download shows the
 * site as the published site does:
 *
 * - `data.js`: every page the site has, and every page its links lead to,
 *   drawn now by the renderer with the preview's code, modules and all,
 *   with where each link leads worked out the way the preview follows it;
 * - `index.html` and `viewer.js`: the page the address's hash names, in a
 *   frame, following its links (`showOfflineSitePages`);
 * - `shared-assets/`: the shared stylesheets the pages load.
 *
 * A browser opening a file from the computer may load other files beside
 * it, but not a module script and not with fetch: so the site's images and
 * downloads are loaded from the site folder beside `_general/`, the shared
 * stylesheets from beside the viewer, and the shared scripts, which are
 * modules, go in each page as data: URLs.
 */
export async function drawOfflineSiteViewer(siteFolder: SiteFolder, siteId: string, turnstileSiteKey: string | undefined): Promise<ZippedFile[]> {
  const site = await openSiteToRender(siteFolder, turnstileSiteKey);
  const loadedSharedFilePaths = new Set<string>();
  const fileAddressInDownload = (servedFile: ServedSiteFile): string => {
    if (servedFile.kind === "public") return relativeAddress(["..", siteId, ...servedFile.filePath.split("/")]);
    loadedSharedFilePaths.add(servedFile.filePath);
    return relativeAddress(servedFile.filePath.split("/"));
  };

  const siteAddressAnswers = new Map<string, Promise<SiteAddressAnswer>>();
  // A clicked link follows a redirect to another site, as the preview does.
  const answerAt = (address: string): Promise<SiteAddressAnswer> => {
    let siteAddressAnswer = siteAddressAnswers.get(address);
    if (!siteAddressAnswer) {
      siteAddressAnswer = answerSiteAddress(site, address, true);
      siteAddressAnswers.set(address, siteAddressAnswer);
    }
    return siteAddressAnswer;
  };
  const offlineLinkTarget = async (href: string, pageAddress: string): Promise<OfflineLinkTarget | null> => {
    const linkTarget = previewLinkTarget(href, pageAddress);
    if (!linkTarget) return null;
    if (linkTarget.kind === "elsewhere") return { open: linkTarget.url };
    if (linkTarget.kind === "site-file") return { open: fileAddressInDownload({ kind: "public", filePath: linkTarget.filePath }) };
    const linkedAnswer = await answerAt(linkTarget.address);
    return linkedAnswer.kind === "elsewhere" ? { open: linkedAnswer.url } : { page: linkedAnswer.address };
  };

  const pagesByAddress: OfflineSitePages["pagesByAddress"] = {};
  const addressesToDraw = await listSiteAddresses(site);
  for (let address = addressesToDraw.shift(); address !== undefined; address = addressesToDraw.shift()) {
    const siteAddressAnswer = await answerAt(address);
    if (siteAddressAnswer.kind !== "page" || Object.hasOwn(pagesByAddress, siteAddressAnswer.address)) continue;
    const page = await preparePreviewPage(siteAddressAnswer.documentHtml, siteAddressAnswer.address, siteFolder, fileAddressInDownload);
    const links: Record<string, OfflineLinkTarget> = {};
    for (const link of page.querySelectorAll("a[href], area[href]")) {
      const href = link.getAttribute("href")!;
      // The navigation script scrolls to a place on the page itself.
      if (href.startsWith("#") || Object.hasOwn(links, href)) continue;
      const linkTarget = await offlineLinkTarget(href, siteAddressAnswer.address);
      if (!linkTarget) continue;
      links[href] = linkTarget;
      if ("page" in linkTarget) addressesToDraw.push(linkTarget.page);
    }
    pagesByAddress[siteAddressAnswer.address] = { documentHtml: previewPageHtml(page), links };
  }
  const notFoundPage = await preparePreviewPage(renderNotFoundPage(site), "/", siteFolder, fileAddressInDownload);
  const offlineSitePages: OfflineSitePages = { pagesByAddress, notFoundDocumentHtml: previewPageHtml(notFoundPage) };

  return [
    { path: "index.html", content: offlineSiteViewerPageHtml },
    { path: "viewer.js", content: `(${showOfflineSitePages})(window.${OFFLINE_SITE_PAGES_GLOBAL}, ${previewLinkHrefInScript()});\n` },
    { path: "data.js", content: `window.${OFFLINE_SITE_PAGES_GLOBAL} = ${JSON.stringify(offlineSitePages)};\n` },
    ...[...loadedSharedFilePaths].sort().map((sharedFilePath) => ({ path: sharedFilePath, content: SHARED_SITE_ASSET_FILES[sharedFilePath]! })),
  ];
}

/** A file's address relative to the viewer, from its path segments, each written as a URL writes it (`my%20photo.jpg`). */
function relativeAddress(pathSegments: string[]): string {
  return pathSegments.map((pathSegment) => encodeURIComponent(pathSegment)).join("/");
}

/**
 * `viewer.js`, in the offline viewer: shows the page the address's hash
 * names (`#about` for `/about`, none for the home page) in the viewer's
 * frame, and follows the links the page's navigation script sends: one of
 * the site's pages by changing the hash, so Back and Forward work, anything
 * else in a new tab. The frame isn't sandboxed: offline there's no sign-in
 * to keep a page away from, and a sandboxed page may not load the files
 * beside the viewer. It runs on its own there, so it uses nothing outside
 * itself.
 */
function showOfflineSitePages(offlineSitePages: OfflineSitePages, linkHrefIn: (messageData: unknown) => string | null) {
  const pageFrame = document.querySelector("iframe")!;
  const ownValue = <Value>(record: Record<string, Value> | undefined, key: string): Value | undefined =>
    record && Object.hasOwn(record, key) ? record[key] : undefined;
  let shownAddress = "/";

  function showAddressedPage() {
    let hashAddress = location.hash.slice(1);
    try {
      hashAddress = decodeURIComponent(hashAddress);
    } catch {
      // A hash that isn't percent-encoded text is read as written.
    }
    shownAddress = `/${hashAddress}`;
    pageFrame.srcdoc = ownValue(offlineSitePages.pagesByAddress, shownAddress)?.documentHtml ?? offlineSitePages.notFoundDocumentHtml;
  }

  // The page shares the viewer's origin, so its title can be the tab's.
  pageFrame.addEventListener("load", () => {
    document.title = pageFrame.contentDocument?.title || "Site preview";
  });
  window.addEventListener("hashchange", showAddressedPage);
  window.addEventListener("message", (messageEvent) => {
    if (messageEvent.source !== pageFrame.contentWindow) return;
    const href = linkHrefIn(messageEvent.data);
    const linkTarget = href === null ? undefined : ownValue(ownValue(offlineSitePages.pagesByAddress, shownAddress)?.links, href);
    if (!linkTarget) return;
    if ("open" in linkTarget) window.open(linkTarget.open, "_blank", "noopener");
    else if (linkTarget.page === shownAddress) showAddressedPage();
    else location.hash = linkTarget.page.slice(1);
  });
  showAddressedPage();
}
