import { Outlet, useParams } from "react-router";
import { Sidebar } from "../app-shell/Sidebar";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Notice } from "../builder-ui/Notice";
import { useSignedInMember } from "../member-sign-in/signed-in-member-context";
import { usePublishedSiteSettings } from "../published-sites/published-site-settings-context";
import { siteLiveAddress } from "../site-domains/site-live-address";
import { OpenSiteContext, requestOpenSiteRecord } from "./open-site-context";

/**
 * Hosted's chrome for a site's screens (`/sites/:siteId/...`): the sidebar
 * in site mode beside the screen. It loads the site once for all of them
 * and hands it, with the signed-in member, to `useOpenSite`.
 */
export function OpenSiteLayout() {
  const siteId = useParams<"siteId">().siteId!;
  const { signedInMember } = useSignedInMember();
  const workersDevSubdomain = usePublishedSiteSettings()?.workersDevSubdomain ?? null;
  const openSiteData = useBuilderApiData(() => requestOpenSiteRecord(siteId), siteId);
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
          <OpenSiteContext value={{ site, signedInMember, refreshOpenSite: openSiteData.reload }}>
            <Outlet />
          </OpenSiteContext>
        )}
      </div>
    </div>
  );
}
