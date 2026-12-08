import { useEffect, useRef, useState } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Notice } from "../builder-ui/Notice";
import { usePublishedSiteSettings } from "../published-sites/published-site-settings-context";
import type { SiteFile } from "../site-files/site-file-requests";
import { siteVersionFolder } from "../site-files/site-version-folder";
import { previewAddressForFile, previewLinkTarget } from "./preview-addresses";
import { previewLinkHrefIn } from "./preview-navigation-script";
import { drawPreviewPage } from "./preview-page-drawing";

/** How long typing pauses before the preview draws again, as hosted waits before posting the edits. */
const PREVIEW_REDRAW_DELAY_MS = 400;

interface LiveSitePreviewProps {
  siteId: string;
  /** The version being edited, as the file list has it. */
  siteFiles: readonly SiteFile[];
  unsavedEdits: ReadonlyMap<string, string>;
  /** The open file, whose page the preview opens on. */
  openFilePath: string;
  onDrawingChange: (drawing: boolean) => void;
}

/** The address the preview draws next, and whether a clicked link asked for it. */
interface RequestedPreviewPage {
  address: string;
  fromLink: boolean;
}

/**
 * Hosted's live preview, drawn in the browser: the open file's page from
 * the version being edited with every unsaved edit laid over it, redrawn
 * once typing pauses. The page shows in a frame that may run its scripts
 * but is sandboxed away from the builder, so they never act with the
 * member's sign-in, and its forms don't send. Its link clicks come back
 * as messages: the preview draws the site's other addresses, and opens
 * site files and other sites in a new tab.
 */
export function LiveSitePreview({ siteId, siteFiles, unsavedEdits, openFilePath, onDrawingChange }: LiveSitePreviewProps) {
  const turnstileSiteKey = usePublishedSiteSettings()?.turnstileSiteKey ?? undefined;
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  const [drawnEdits, setDrawnEdits] = useState(unsavedEdits);
  const [requestedPage, setRequestedPage] = useState<RequestedPreviewPage>(() => ({ address: previewAddressForFile(openFilePath), fromLink: false }));
  const [shownPage, setShownPage] = useState<{ address: string; documentHtml: string }>();
  const [drawError, setDrawError] = useState<string>();

  useEffect(() => {
    const redrawTimer = window.setTimeout(() => setDrawnEdits(unsavedEdits), PREVIEW_REDRAW_DELAY_MS);
    return () => window.clearTimeout(redrawTimer);
  }, [unsavedEdits]);

  useEffect(() => {
    let drawSuperseded = false;
    onDrawingChange(true);
    drawPreviewPage(siteVersionFolder(siteFiles, drawnEdits), requestedPage.address, {
      turnstileSiteKey,
      followRedirectElsewhere: requestedPage.fromLink,
    })
      .then(
        (drawnPage) => {
          if (drawSuperseded) return;
          setDrawError(undefined);
          if (drawnPage.kind === "page") {
            setShownPage(drawnPage);
            return;
          }
          window.open(drawnPage.url, "_blank", "noopener,noreferrer");
          // The frame stays on the page it showed, which edits keep redrawing.
          setRequestedPage({ address: shownPage?.address ?? previewAddressForFile(openFilePath), fromLink: false });
        },
        (drawFailure) => {
          if (!drawSuperseded) setDrawError(builderApiErrorMessage(drawFailure));
        },
      )
      .finally(() => {
        if (!drawSuperseded) onDrawingChange(false);
      });
    return () => {
      drawSuperseded = true;
      onDrawingChange(false);
    };
    // shownPage and openFilePath only say where a redirect elsewhere leaves the frame; neither calls for a redraw.
  }, [siteFiles, drawnEdits, requestedPage, turnstileSiteKey, onDrawingChange]);

  useEffect(() => {
    function followPreviewLink(messageEvent: MessageEvent) {
      if (!shownPage || messageEvent.source !== previewFrameRef.current?.contentWindow) return;
      const href = previewLinkHrefIn(messageEvent.data);
      const linkTarget = href === null ? null : previewLinkTarget(href, shownPage.address);
      if (!linkTarget) return;
      if (linkTarget.kind === "site-page") {
        setRequestedPage({ address: linkTarget.address, fromLink: true });
        return;
      }
      const openedAddress =
        linkTarget.kind === "site-file"
          ? builderApiClient.sites[":siteId"].files[":filePath{.+}"].$path({ param: { siteId, filePath: linkTarget.filePath } })
          : linkTarget.url;
      window.open(openedAddress, "_blank", "noopener,noreferrer");
    }
    window.addEventListener("message", followPreviewLink);
    return () => window.removeEventListener("message", followPreviewLink);
  }, [shownPage, siteId]);

  return (
    <div className="flex h-full flex-col">
      {drawError && (
        <div className="px-4 pt-3">
          <Notice tone="error">{drawError}</Notice>
        </div>
      )}
      <div className="min-h-0 flex-1">
        {shownPage ? (
          // allow-scripts only: without allow-same-origin the page's scripts can't use the builder's sign-in, and without allow-forms its forms don't send.
          <iframe
            ref={previewFrameRef}
            srcDoc={shownPage.documentHtml}
            title="Live preview"
            sandbox="allow-scripts"
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-neutral-500">Rendering preview…</div>
        )}
      </div>
    </div>
  );
}
