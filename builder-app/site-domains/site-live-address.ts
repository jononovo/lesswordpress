import { publishedSiteWorkerNameForSite } from "../../site-publisher/published-site-worker-name";

/**
 * A published site's free address, `https://lesswordpress-site-<id>.<subdomain>.workers.dev`:
 * its Worker's name on the account's workers.dev subdomain. Null while the
 * subdomain isn't known, as in local development.
 */
export function siteWorkersDevAddress(siteId: string, workersDevSubdomain: string | null): string | null {
  if (!workersDevSubdomain) return null;
  return `https://${publishedSiteWorkerNameForSite(siteId)}.${workersDevSubdomain}.workers.dev`;
}

/** Where a site is visited: its first domain when it has one, otherwise its workers.dev address. */
export function siteLiveAddress(site: { id: string; domains: string[] }, workersDevSubdomain: string | null): string | null {
  const [firstDomain] = site.domains;
  return firstDomain ? `https://${firstDomain}` : siteWorkersDevAddress(site.id, workersDevSubdomain);
}
