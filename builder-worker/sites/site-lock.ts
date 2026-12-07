import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { sitesTable } from "../../database/sites-table";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import type { BuilderSite } from "./site-records";

/** Locks or unlocks the site. Locking a locked site, or unlocking an unlocked one, changes nothing. */
export async function setSiteLocked(database: DrizzleD1Database, site: BuilderSite, locked: boolean, changedBy: string): Promise<void> {
  if ((site.lockedAt !== null) === locked) return;
  const changedAt = new Date();
  await database.batch([
    database
      .update(sitesTable)
      .set({ lockedAt: locked ? changedAt : null, updatedAt: changedAt })
      .where(eq(sitesTable.id, site.id)),
    auditLogEntryStatement(database, {
      actorEmail: changedBy,
      action: locked ? "site.lock" : "site.unlock",
      siteId: site.id,
      target: null,
      metadata: null,
    }),
  ]);
}
