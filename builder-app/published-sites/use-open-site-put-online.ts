import { useState } from "react";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";

/** Putting the open site's live version online, and how the last time went. */
export interface OpenSitePutOnline {
  /** Builds the live version in the browser, uploads it and makes it live; the site loads again after. */
  start: () => Promise<void>;
  running: boolean;
  /** Why the last put online failed, as the online bar shows it; cleared when the next one starts. */
  failureMessage: string | null;
}

/**
 * The open site's put online, shared by every screen of the site: Publish
 * and Restore start one once the live version has changed, the online bar
 * starts one on its button, and the bar shows it running, and why it
 * failed, so it can be tried again. A run belongs to the site it started
 * on, so another site's screens don't show it.
 */
export function useOpenSitePutOnline(siteId: string, refreshOpenSite: () => Promise<void>): OpenSitePutOnline {
  const [putOnlineRun, setPutOnlineRun] = useState<{ siteId: string; running: boolean; failureMessage: string | null }>();

  async function start() {
    setPutOnlineRun({ siteId, running: true, failureMessage: null });
    let failureMessage: string | null = null;
    try {
      // The upload module carries the site renderer, so it loads only when a site goes online.
      const { putSiteOnline } = await import("./published-site-version-upload");
      await putSiteOnline(siteId);
    } catch (putOnlineFailure) {
      failureMessage = builderApiErrorMessage(putOnlineFailure);
    }
    await refreshOpenSite();
    setPutOnlineRun({ siteId, running: false, failureMessage });
  }

  const openSiteRun = putOnlineRun?.siteId === siteId ? putOnlineRun : undefined;
  return { start, running: openSiteRun?.running ?? false, failureMessage: openSiteRun?.failureMessage ?? null };
}
