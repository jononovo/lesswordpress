import { asc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { siteDomainsTable } from "../../database/site-domains-table";
import { sitesTable, type SiteRecord } from "../../database/sites-table";

/** A site as the builder shows it: its row and the hostnames that serve it. */
export type BuilderSite = SiteRecord & { domains: string[] };

export async function findBuilderSite(database: DrizzleD1Database, siteId: string): Promise<BuilderSite | undefined> {
  const [siteRecord] = await database.select().from(sitesTable).where(eq(sitesTable.id, siteId)).limit(1);
  if (!siteRecord) return undefined;
  const siteDomains = await database
    .select({ hostname: siteDomainsTable.hostname })
    .from(siteDomainsTable)
    .where(eq(siteDomainsTable.siteId, siteId))
    .orderBy(asc(siteDomainsTable.hostname));
  return { ...siteRecord, domains: siteDomains.map((siteDomain) => siteDomain.hostname) };
}

/** Every site, by id. */
export async function listBuilderSites(database: DrizzleD1Database): Promise<BuilderSite[]> {
  const [siteRecords, siteDomains] = await Promise.all([
    database.select().from(sitesTable).orderBy(asc(sitesTable.id)),
    database.select().from(siteDomainsTable).orderBy(asc(siteDomainsTable.hostname)),
  ]);
  return siteRecords.map((siteRecord) => ({
    ...siteRecord,
    domains: siteDomains.filter((siteDomain) => siteDomain.siteId === siteRecord.id).map((siteDomain) => siteDomain.hostname),
  }));
}
