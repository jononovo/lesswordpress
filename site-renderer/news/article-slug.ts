/**
 * Article slug rules. The slug is an article's file name in `pages/news/`
 * (without `.md`) and the last part of its address. Lowercase letters,
 * digits and hyphens, starting and ending with a letter or digit, and up
 * to 100 characters, which fits WordPress post names.
 */
export const ARTICLE_SLUG_MAX_LENGTH = 100;

const ARTICLE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export function isValidArticleSlug(slug: string): boolean {
  return ARTICLE_SLUG_RE.test(slug) && slug.length <= ARTICLE_SLUG_MAX_LENGTH;
}
