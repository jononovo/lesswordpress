import { Fragment, useState } from "react";
import { Outlet, useParams } from "react-router";
import { Sidebar } from "../app-shell/Sidebar";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Notice } from "../builder-ui/Notice";
import { useSignedInMember } from "../member-sign-in/signed-in-member-context";
import { SiteOnlineBar } from "../published-sites/SiteOnlineBar";
import { usePublishedSiteSettings } from "../published-sites/published-site-settings-context";
import { siteLiveVersionIsOnline } from "../published-sites/site-online-status";
import { useOpenSitePutOnline } from "../published-sites/use-open-site-put-online";
import { siteLiveAddress } from "../site-domains/site-live-address";
import { SiteDraftBar } from "../site-versions/SiteDraftBar";
import { OpenSiteContext, requestOpenSiteRecord } from "./open-site-context";

/**
 * Hosted's chrome for a site's screens (`/sites/:siteId/...`): the sidebar
 * in site mode beside the screen, and above it, as hosted's site layout
 * has its DraftBar, the draft bar while there are unpublished changes and
 * the online bar while the live version isn't online as it is. It loads
 * the site once for all of them and hands it, with the signed-in member
 * and the site's put online, to `useOpenSite`.
 */
export function OpenSiteLayout() {
  const siteId = useParams<"siteId">().siteId!;
  const { signedInMember } = useSignedInMember();
  const workersDevSubdomain = usePublishedSiteSettings()?.workersDevSubdomain ?? null;
  const openSiteData = useBuilderApiData(() => requestOpenSiteRecord(siteId), siteId);
  const putOnline = useOpenSitePutOnline(siteId, openSiteData.reload);
  // A discarded draft takes the site back to its live version, so the screen starts afresh with those files.
  const [discardedDraftCount, setDiscardedDraftCount] = useState(0);
  const site = openSiteData.data;
  return (
    <div className="flex h-screen w-screen bg-neutral-50">
      {site && (
        <Sidebar mode={{ kind: "site", siteId: site.id, displayName: site.displayName, liveSiteAddress: siteLiveAddress(site, workersDevSubdomain) }} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {openSiteData.loadError && (
          <div className="px-6 pt-6">
            <Notice tone="error">{openSiteData.loadError}</Notice>
          </div>
        )}
        {site && (
          <OpenSiteContext value={{ site, signedInMember, refreshOpenSite: openSiteData.reload, putOnline }}>
            {site.draftVersion && <SiteDraftBar onDraftDiscarded={() => setDiscardedDraftCount((draftCount) => draftCount + 1)} />}
            {(!siteLiveVersionIsOnline(site) || putOnline.running) && <SiteOnlineBar />}
            <Fragment key={discardedDraftCount}>
              <Outlet />
            </Fragment>
          </OpenSiteContext>
        )}
      </div>
    </div>
  );
}
