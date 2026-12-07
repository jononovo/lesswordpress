const databaseMigrationSqlByPath = import.meta.glob<string>("./migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Runs every migration in `database/migrations/`, in order, on a local D1, as `wrangler d1 migrations apply` does. */
export async function applyDatabaseMigrations(database: D1Database): Promise<void> {
  for (const migrationPath of Object.keys(databaseMigrationSqlByPath).sort()) {
    for (const migrationStatement of databaseMigrationSqlByPath[migrationPath]!.split("--> statement-breakpoint")) {
      if (migrationStatement.trim()) await database.prepare(migrationStatement).run();
    }
  }
}
