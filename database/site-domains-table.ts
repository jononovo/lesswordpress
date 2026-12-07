import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sitesTable } from "./sites-table";

/** Hostnames that serve a site (`www.example.org`), lower-cased. A hostname serves one site at most. */
export const siteDomainsTable = sqliteTable(
  "site_domains",
  {
    hostname: text("hostname").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sitesTable.id, { onDelete: "cascade" }),
  },
  (table) => [index("site_domains_site_id_index").on(table.siteId)],
);
