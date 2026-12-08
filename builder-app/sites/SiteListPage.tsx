import { ArrowRight, ExternalLink, Lock } from "lucide-react";
import { Link } from "react-router";
import { TopBar } from "../app-shell/TopBar";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Card, CardBody } from "../builder-ui/Card";
import { Notice } from "../builder-ui/Notice";
import { usePublishedSiteSettings } from "../published-sites/published-site-settings-context";
import { siteLiveVersionIsOnline } from "../published-sites/site-online-status";
import { siteLiveAddress } from "../site-domains/site-live-address";
import { AddSiteMenu } from "./AddSiteMenu";
import { SiteCardMenu } from "./SiteCardMenu";
import { requestSiteList } from "./site-list-request";

/** Hosted's dashboard: every site as a card, with "Add new site" and each site's menu, and which sites aren't online as they are. */
export function SiteListPage() {
  const siteList = useBuilderApiData(requestSiteList, "site-list");
  const workersDevSubdomain = usePublishedSiteSettings()?.workersDevSubdomain ?? null;
  const sites = siteList.data;
  return (
    <>
      <TopBar title="Sites" subtitle={sites && `${sites.length} configured`} actions={<AddSiteMenu onSiteCreated={siteList.reload} />} />
      <div className="flex-1 space-y-4 overflow-y-auto p-6">
        {siteList.loadError && <Notice tone="error">{siteList.loadError}</Notice>}
        {sites?.length === 0 && (
          <Notice tone="info" title="No sites yet">
            Click <strong>Add new site</strong> in the top right to clone the <code>default</code> template.
          </Notice>
        )}
        {sites && sites.length > 0 && (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sites.map((site) => {
              const liveAddress = siteLiveAddress(site, workersDevSubdomain);
              return (
                <li key={site.id}>
                  <Card className="h-full">
                    <CardBody className="flex h-full flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link to={`/sites/${site.id}`} className="text-base font-semibold text-neutral-900 hover:underline">
                            {site.displayName}
                          </Link>
                          <p className="text-xs text-neutral-500">{site.id}</p>
                        </div>
                        <div className="flex flex-shrink-0 items-start gap-1">
                          {site.draftVersion && (
                            <span
                              className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                              title="Saved changes that aren't live yet. Publish them from the site's pages."
                            >
                              draft
                            </span>
                          )}
                          {!siteLiveVersionIsOnline(site) && (
                            <span
                              className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                              title="The live version isn't online yet. Put it online from the site's pages."
                            >
                              not online
                            </span>
                          )}
                          {site.lockedAt && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                              title="Site is locked. Unlock from the menu to edit."
                            >
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              locked
                            </span>
                          )}
                          <SiteCardMenu siteId={site.id} displayName={site.displayName} locked={site.lockedAt !== null} onSiteChanged={siteList.reload} />
                        </div>
                      </div>
                      <dl className="space-y-1 text-xs text-neutral-600">
                        <div className="flex items-center gap-2">
                          <dt className="w-24 text-neutral-500">Live version</dt>
                          <dd className="truncate font-mono text-neutral-800">{site.liveVersion}</dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <dt className="w-24 text-neutral-500">Domains</dt>
                          <dd className="truncate text-neutral-800">{site.domains.length > 0 ? site.domains.join(", ") : "—"}</dd>
                        </div>
                      </dl>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                        {liveAddress && (
                          <a
                            href={liveAddress}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-900"
                          >
                            View site
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        <Link to={`/sites/${site.id}`} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-neutral-900 hover:underline">
                          Open builder
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </CardBody>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
