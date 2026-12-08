/** The message a preview page posts to the builder when one of its links is clicked. */
const PREVIEW_LINK_MESSAGE_TYPE = "lesswordpress-preview-link";

/**
 * Runs in the preview's frame, which can't open the site's other addresses
 * or other sites itself. A click on a link that the page's own scripts
 * left alone (a video popup link is theirs) is sent to the builder to
 * follow. A link to a place on the same page scrolls there, as it would.
 */
function sendPreviewLinksToBuilder(linkMessageType: string) {
  // On the window, so the page's own click handlers on the document have run first.
  window.addEventListener("click", (clickEvent) => {
    if (clickEvent.defaultPrevented || clickEvent.button !== 0) return;
    const link = clickEvent.target instanceof Element ? clickEvent.target.closest("a[href], area[href]") : null;
    if (!link) return;
    clickEvent.preventDefault();
    const href = link.getAttribute("href") ?? "";
    if (!href.startsWith("#")) {
      window.parent.postMessage({ type: linkMessageType, href }, "*");
      return;
    }
    let fragment = href.slice(1);
    try {
      fragment = decodeURIComponent(fragment);
    } catch {
      // A fragment that isn't percent-encoded text is looked for as written.
    }
    const fragmentTarget = fragment ? (document.getElementById(fragment) ?? document.getElementsByName(fragment)[0]) : undefined;
    if (fragmentTarget) fragmentTarget.scrollIntoView();
    else if (fragment === "" || fragment.toLowerCase() === "top") window.scrollTo(0, 0);
  });
}

/** Adds the script first in the page's head, so links work from the start. */
export function addPreviewNavigationScript(page: Document): void {
  const navigationScript = page.createElement("script");
  navigationScript.textContent = `(${sendPreviewLinksToBuilder})(${JSON.stringify(PREVIEW_LINK_MESSAGE_TYPE)});`;
  page.head.insertBefore(navigationScript, page.head.firstChild);
}

/** The link a message from the preview's frame asks the builder to follow; null for any other message. */
export function previewLinkHrefIn(messageData: unknown): string | null {
  return linkHrefInPreviewMessage(messageData, PREVIEW_LINK_MESSAGE_TYPE);
}

/** `previewLinkHrefIn` as a script, for a page that follows a preview page's links itself: the download's offline viewer. */
export function previewLinkHrefInScript(): string {
  return `(messageData) => (${linkHrefInPreviewMessage})(messageData, ${JSON.stringify(PREVIEW_LINK_MESSAGE_TYPE)})`;
}

/** Uses nothing outside itself, so a script can carry it as it is. */
function linkHrefInPreviewMessage(messageData: unknown, linkMessageType: string): string | null {
  if (typeof messageData !== "object" || messageData === null) return null;
  const { type, href } = messageData as Record<string, unknown>;
  return type === linkMessageType && typeof href === "string" ? href : null;
}
