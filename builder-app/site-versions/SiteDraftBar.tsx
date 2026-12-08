import { parseResponse } from "hono/client";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { useState } from "react";
import { hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "../builder-ui/Button";
import { useOpenSite } from "../open-site/open-site-context";
import { siteHasBeenPutOnline } from "../published-sites/site-online-status";

interface SiteDraftBarProps {
  /** After a discard, the screen shows the live version's files again. */
  onDraftDiscarded: () => void;
}

/**
 * Hosted's DraftBar, on every screen of a site with unpublished changes.
 * Saves go to the draft; Publish makes it live and then puts the site
 * online, which the online bar shows; Discard throws it away. Hosted's
 * "Preview draft" link is Share preview here: the draft goes up as a
 * version that isn't live, and its link shows with a way to copy it.
 * Sharing needs `version.publish`, which a locked site still allows, and a
 * site that has been put online: a preview is a version of the site's
 * Worker, which its first upload makes.
 */
export function SiteDraftBar({ onDraftDiscarded }: SiteDraftBarProps) {
  const { site, signedInMember, refreshOpenSite, putOnline } = useOpenSite();
  const [busy, setBusy] = useState(false);
  const [sharingPreview, setSharingPreview] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewLink, setPreviewLink] = useState<string | null>(null);
  const [previewLinkCopied, setPreviewLinkCopied] = useState(false);
  const locked = site.lockedAt !== null;
  const canPublish = hasCapability(signedInMember.role, "version.publish", { siteLocked: locked });
  const canSharePreview = hasCapability(signedInMember.role, "version.publish") && siteHasBeenPutOnline(site);

  /** Publish or Discard, as hosted's `send`: the request, then what follows it, then the site loads again, and this bar goes. */
  async function changeDraft(draftRequest: () => Promise<unknown>, afterDraftChange: () => void) {
    setBusy(true);
    setError(null);
    try {
      await draftRequest();
      setConfirmDiscard(false);
      afterDraftChange();
      await refreshOpenSite();
    } catch (draftChangeFailure) {
      setError(builderApiErrorMessage(draftChangeFailure));
    } finally {
      setBusy(false);
    }
  }

  // Once the draft is the live version, the online bar shows the site going online.
  const publishDraft = () =>
    changeDraft(() => parseResponse(builderApiClient.sites[":siteId"].publish.$post({ param: { siteId: site.id } })), () => void putOnline.start());

  const discardDraft = () =>
    changeDraft(() => parseResponse(builderApiClient.sites[":siteId"].draft.$delete({ param: { siteId: site.id } })), onDraftDiscarded);

  async function sharePreview() {
    setSharingPreview(true);
    setError(null);
    try {
      // The upload module carries the site renderer, so it loads only when a preview is shared.
      const { shareSiteDraftPreview } = await import("../published-sites/published-site-version-upload");
      setPreviewLink(await shareSiteDraftPreview(site.id));
    } catch (shareFailure) {
      setError(builderApiErrorMessage(shareFailure));
    } finally {
      setSharingPreview(false);
    }
  }

  function copyPreviewLink(sharedPreviewLink: string) {
    void navigator.clipboard.writeText(sharedPreviewLink).then(() => {
      setPreviewLinkCopied(true);
      window.setTimeout(() => setPreviewLinkCopied(false), 1500);
    });
  }

  const disabled = busy || sharingPreview || putOnline.running;
  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="font-medium">Unpublished changes</p>
        <p className="text-amber-800">Visitors see the live site until they’re published.</p>
        {canSharePreview && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void sharePreview()}
            className="inline-flex items-center gap-1 underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sharingPreview ? "Sharing preview…" : "Share preview"}
            <Share2 className="h-3 w-3" />
          </button>
        )}
        {previewLink && (
          <span className="inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <a href={previewLink} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 break-all underline underline-offset-2">
              {new URL(previewLink).host}
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
            <button type="button" onClick={() => copyPreviewLink(previewLink)} className="inline-flex items-center gap-1 underline underline-offset-2">
              {previewLinkCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {previewLinkCopied ? "Copied" : "Copy link"}
            </button>
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {!canPublish ? (
            <p className="text-amber-800">{locked ? "The site is locked: unlock it to publish." : "An admin or editor publishes them."}</p>
          ) : confirmDiscard ? (
            <>
              <span>Throw away all unpublished changes?</span>
              <Button size="sm" variant="danger" disabled={disabled} onClick={() => void discardDraft()}>
                Discard
              </Button>
              <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setConfirmDiscard(false)}>
                Keep
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setConfirmDiscard(true)}>
                Discard…
              </Button>
              <Button size="sm" disabled={disabled} onClick={() => void publishDraft()}>
                {busy ? "Working…" : "Publish"}
              </Button>
            </>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-red-700">{error}</p>}
    </div>
  );
}
