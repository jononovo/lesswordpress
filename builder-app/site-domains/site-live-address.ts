import { publishedSiteWorkerNameForSite } from "../../site-publisher/published-site-worker-name";
import { siteHasBeenPutOnline } from "../published-sites/site-online-status";

/** What a site's addresses come from, as the builder API answers the site. */
interface SiteAddressSource {
  id: string;
  domains: string[];
  onlineLiveVersionChangeCount: number | null;
}

/**
 * A published site's free address, `https://lesswordpress-site-<id>.<subdomain>.workers.dev`:
 * its Worker's name on the account's workers.dev subdomain. Null while the
 * subdomain isn't known, as in local development, and until the site is
 * first put online, before which it leads nowhere.
 */
export function siteWorkersDevAddress(site: Omit<SiteAddressSource, "domains">, workersDevSubdomain: string | null): string | null {
  if (!workersDevSubdomain || !siteHasBeenPutOnline(site)) return null;
  return `https://${publishedSiteWorkerNameForSite(site.id)}.${workersDevSubdomain}.workers.dev`;
}

/** Where a site is visited: its first domain when it has one, otherwise its workers.dev address. Null until it is first put online. */
export function siteLiveAddress(site: SiteAddressSource, workersDevSubdomain: string | null): string | null {
  if (!siteHasBeenPutOnline(site)) return null;
  const [firstDomain] = site.domains;
  return firstDomain ? `https://${firstDomain}` : siteWorkersDevAddress(site, workersDevSubdomain);
}
