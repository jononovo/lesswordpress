import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sitesTable } from "../../database/sites-table";
import { submissionsTable } from "../../database/submissions-table";
import { detachPublishedSiteDomain } from "../../site-publisher/published-site-domain-attachment";
import { publishedSiteWorkerNameForSite } from "../../site-publisher/published-site-worker-name";
import { deletePublishedSiteWorker } from "../../site-publisher/published-site-worker-script";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { findCloudflareAccountCredentials } from "../cloudflare-account-credentials";
import type { BuilderSite } from "./site-records";

/**
 * Deletes a site for good, in hosted LessWordPress's order: what serves
 * it first (its domains and published Worker on Cloudflare; if that fails,
 * nothing else changes and the delete can be tried again), then its row,
 * with its versions and domains. Submissions and audit rows stay, with the
 * site set to null; the `site.delete` row keeps the id in `target`.
 *
 * File contents stay in R2: other versions and sites may share them.
 */
export async function deleteSite(builderWorkerEnv: BuilderWorkerEnv, site: BuilderSite, deletedBy: string): Promise<void> {
  const credentials = findCloudflareAccountCredentials(builderWorkerEnv);
  if (credentials) {
    const publishedSiteWorkerName = publishedSiteWorkerNameForSite(site.id);
    for (const hostname of site.domains) await detachPublishedSiteDomain(credentials, publishedSiteWorkerName, hostname);
    await deletePublishedSiteWorker(credentials, publishedSiteWorkerName);
  }

  const database = drizzle(builderWorkerEnv.DB);
  await database.batch([
    database.update(submissionsTable).set({ siteId: null }).where(eq(submissionsTable.siteId, site.id)),
    database.delete(sitesTable).where(eq(sitesTable.id, site.id)),
    auditLogEntryStatement(database, {
      actorEmail: deletedBy,
      action: "site.delete",
      siteId: null,
      target: site.id,
      metadata: { displayName: site.displayName, domains: site.domains, liveVersion: site.liveVersion },
    }),
  ]);
}
