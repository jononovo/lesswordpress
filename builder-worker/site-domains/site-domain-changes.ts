import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { siteDomainsTable } from "../../database/site-domains-table";
import {
  attachPublishedSiteDomain,
  detachPublishedSiteDomain,
  findZoneIdForHostname,
} from "../../site-publisher/published-site-domain-attachment";
import { publishedSiteWorkerNameForSite } from "../../site-publisher/published-site-worker-name";
import { publishedSiteWorkerExists } from "../../site-publisher/published-site-worker-script";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { findCloudflareAccountCredentials } from "../cloudflare-account-credentials";
import type { BuilderSite } from "../sites/site-records";
import { MAX_SITE_DOMAINS, requireHostnamesFree } from "./site-hostnames";

/**
 * Connects a hostname to the site. A published site is attached to it on
 * Cloudflare straight away; a site that hasn't been published gets it at
 * its first publish, once its domain is found on the account. When
 * Cloudflare refuses, nothing is saved.
 */
export async function connectSiteDomain(builderWorkerEnv: BuilderWorkerEnv, site: BuilderSite, hostname: string, connectedBy: string) {
  const database = drizzle(builderWorkerEnv.DB);
  if (site.domains.includes(hostname)) refuseBuilderRequest(400, { error: `"${hostname}" is already connected.` });
  if (site.domains.length >= MAX_SITE_DOMAINS) {
    refuseBuilderRequest(400, { error: `A site can have at most ${MAX_SITE_DOMAINS} domains.` });
  }
  await requireHostnamesFree(database, [hostname]);

  const credentials = findCloudflareAccountCredentials(builderWorkerEnv);
  const publishedSiteWorkerName = publishedSiteWorkerNameForSite(site.id);
  if (credentials) {
    if (await publishedSiteWorkerExists(credentials, publishedSiteWorkerName)) {
      await attachPublishedSiteDomain(credentials, publishedSiteWorkerName, hostname);
    } else {
      await findZoneIdForHostname(credentials, hostname);
    }
  }
  await database.batch([
    database.insert(siteDomainsTable).values({ hostname, siteId: site.id }),
    auditLogEntryStatement(database, {
      actorEmail: connectedBy,
      action: "site.update",
      siteId: site.id,
      target: "domains",
      metadata: { connected: hostname },
    }),
  ]);
  return { hostname, siteId: site.id };
}

/** Disconnects a hostname: detaches it from the site's Worker on Cloudflare, then forgets it. */
export async function removeSiteDomain(builderWorkerEnv: BuilderWorkerEnv, site: BuilderSite, hostname: string, removedBy: string) {
  if (!site.domains.includes(hostname)) refuseBuilderRequest(404, { error: `"${hostname}" isn't connected to this site.` });
  const credentials = findCloudflareAccountCredentials(builderWorkerEnv);
  if (credentials) await detachPublishedSiteDomain(credentials, publishedSiteWorkerNameForSite(site.id), hostname);
  const database = drizzle(builderWorkerEnv.DB);
  await database.batch([
    database.delete(siteDomainsTable).where(eq(siteDomainsTable.hostname, hostname)),
    auditLogEntryStatement(database, {
      actorEmail: removedBy,
      action: "site.update",
      siteId: site.id,
      target: "domains",
      metadata: { removed: hostname },
    }),
  ]);
}
