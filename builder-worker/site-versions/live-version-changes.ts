import { eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { sitesTable } from "../../database/sites-table";

/**
 * Counts one change to the site's live version or its file list, as a
 * statement for the batch that makes the change. The live version changes
 * first and the browser puts it online after, so until the count it last
 * put online catches up, the builder shows that the site isn't online yet.
 */
export function countLiveVersionChangeStatement(database: DrizzleD1Database, siteId: string) {
  return database
    .update(sitesTable)
    .set({ liveVersionChangeCount: sql`${sitesTable.liveVersionChangeCount} + 1` })
    .where(eq(sitesTable.id, siteId));
}

/**
 * Records the live version as online at the change count the browser built
 * it from, once its deploy has succeeded. The last deploy decides what
 * visitors see, so its count is recorded as it is, even below the one
 * recorded before.
 */
export function recordLiveVersionOnlineStatement(database: DrizzleD1Database, siteId: string, liveVersionChangeCount: number) {
  return database.update(sitesTable).set({ onlineLiveVersionChangeCount: liveVersionChangeCount }).where(eq(sitesTable.id, siteId));
}
