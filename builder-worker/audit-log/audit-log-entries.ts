import type { DrizzleD1Database } from "drizzle-orm/d1";
import { auditLogTable, type AuditAction } from "../../database/audit-log-table";

export interface AuditLogEntry {
  actorEmail: string;
  action: AuditAction;
  siteId: string | null;
  target: string | null;
  metadata: Record<string, unknown> | null;
}

/**
 * The audit row for a change, as a statement to run in the same D1 batch
 * as the change itself, so the two are saved together.
 */
export function auditLogEntryStatement(database: DrizzleD1Database, auditLogEntry: AuditLogEntry) {
  return database.insert(auditLogTable).values(auditLogEntry);
}
