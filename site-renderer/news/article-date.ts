/**
 * An article's YYYY-MM-DD date in the long form shown on article pages and
 * news cards ("April 30, 2026"). An unparseable date is shown as written,
 * so an article never silently loses its date.
 */
export function formatArticleDate(isoDate: string): string {
  const date = new Date(isoDate + "T00:00:00Z");
  if (isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
