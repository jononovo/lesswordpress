import { parseResponse } from "hono/client";
import { Link } from "react-router";
import { hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import { builderApiClient } from "../builder-api/builder-api-client";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Card, CardBody, CardHeader } from "../builder-ui/Card";
import { Notice } from "../builder-ui/Notice";
import { useOpenSite } from "../open-site/open-site-context";
import { usePublishedSiteSettings } from "../published-sites/published-site-settings-context";
import { ConnectDomainPanel } from "../site-domains/ConnectDomainPanel";
import { siteWorkersDevAddress } from "../site-domains/site-live-address";

/** How many files the live version has, and how many versions the site keeps. */
async function loadSiteVersionCounts(siteId: string, liveVersion: string) {
  const [liveVersionFiles, siteVersions] = await Promise.all([
    parseResponse(builderApiClient.sites[":siteId"].files.$get({ param: { siteId }, query: { version: liveVersion } })),
    parseResponse(builderApiClient.sites[":siteId"].versions.$get({ param: { siteId } })),
  ]);
  return { liveVersionFileCount: liveVersionFiles.items.length, versionCount: siteVersions.versions.length };
}

/** Hosted's site dashboard: the live version, the site's versions with a link to manage them, and its addresses. */
export function SiteDashboardPage() {
  const { site, signedInMember, refreshOpenSite } = useOpenSite();
  const workersDevSubdomain = usePublishedSiteSettings()?.workersDevSubdomain ?? null;
  const siteVersionCounts = useBuilderApiData(() => loadSiteVersionCounts(site.id, site.liveVersion), `${site.id}/${site.liveVersion}`);
  if (!siteVersionCounts.data) {
    return <div className="flex-1 overflow-y-auto p-6">{siteVersionCounts.loadError && <Notice tone="error">{siteVersionCounts.loadError}</Notice>}</div>;
  }
  const { liveVersionFileCount, versionCount } = siteVersionCounts.data;
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mb-6">
        <h1 className="text-lg font-semibold leading-tight">{site.displayName}</h1>
        <p className="text-sm text-neutral-500">{site.id}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Live version</p>
          </CardHeader>
          <CardBody>
            <p className="font-mono text-sm">{site.liveVersion}</p>
            <p className="mt-1 text-xs text-neutral-500">
              {liveVersionFileCount} file{liveVersionFileCount === 1 ? "" : "s"}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Versions</p>
          </CardHeader>
          <CardBody>
            <p className="text-2xl font-semibold">{versionCount}</p>
            <Link to={`/sites/${site.id}/versions`} className="text-xs text-neutral-600 hover:underline">
              Manage versions →
            </Link>
          </CardBody>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Addresses</p>
        </CardHeader>
        <CardBody>
          <ConnectDomainPanel
            siteId={site.id}
            freeAddress={siteWorkersDevAddress(site.id, workersDevSubdomain)}
            domains={site.domains}
            canManageDomains={hasCapability(signedInMember.role, "site.manage", { siteLocked: site.lockedAt !== null })}
            onDomainsChanged={refreshOpenSite}
          />
        </CardBody>
      </Card>
    </div>
  );
}
