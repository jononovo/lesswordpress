/** Where a submission stands in the inbox. Kept apart from the table so the builder app can list them without Drizzle. */
export const SUBMISSION_STATUSES = ["new", "reviewed", "archived"] as const;
