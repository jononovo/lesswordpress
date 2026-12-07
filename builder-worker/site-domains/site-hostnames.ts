import { inArray } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import { siteDomainsTable } from "../../database/site-domains-table";
import { refuseBuilderRequest } from "../builder-route-refusal";

/** At most this many domains per site, as in hosted LessWordPress. */
export const MAX_SITE_DOMAINS = 10;

const HOSTNAME_RULE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** A hostname for a site (`www.example.org`), trimmed and lower-cased. */
export const siteHostnameSchema = z.string().trim().toLowerCase().regex(HOSTNAME_RULE, "Enter a domain, such as www.example.org.");

/** Refuses (400) any hostname that already serves another site. */
export async function requireHostnamesFree(database: DrizzleD1Database, hostnames: string[]): Promise<void> {
  if (hostnames.length === 0) return;
  const [takenDomain] = await database
    .select({ hostname: siteDomainsTable.hostname })
    .from(siteDomainsTable)
    .where(inArray(siteDomainsTable.hostname, hostnames))
    .limit(1);
  if (takenDomain) refuseBuilderRequest(400, { error: `"${takenDomain.hostname}" is already used by another site.` });
}
