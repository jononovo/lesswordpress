/**
 * Article slug rules. The slug is an article's file name in `pages/news/`
 * (without `.md`) and the last part of its address. Lowercase letters,
 * digits and hyphens, starting and ending with a letter or digit, and up
 * to 100 characters, which fits WordPress post names.
 */
export const ARTICLE_SLUG_MAX_LENGTH = 100;

/** The slug rule without anchors, as a form field's `pattern` takes it; browsers read it with the `v` flag, so `-` is escaped. */
export const ARTICLE_SLUG_PATTERN = "[a-z0-9](?:[a-z0-9\\-]*[a-z0-9])?";

const ARTICLE_SLUG_RE = new RegExp(`^${ARTICLE_SLUG_PATTERN}$`);

export function isValidArticleSlug(slug: string): boolean {
  return ARTICLE_SLUG_RE.test(slug) && slug.length <= ARTICLE_SLUG_MAX_LENGTH;
}

/** The slug a title suggests, kept to the slug rule: `Spring Open Day!` → `spring-open-day`. The News screen and the CLI use it. */
export function articleSlugForTitle(articleTitle: string): string {
  return articleTitle
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, ARTICLE_SLUG_MAX_LENGTH);
}
