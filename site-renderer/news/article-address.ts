import type { ArticleSummary } from "./news-articles";

/**
 * An article's address: `/news/<slug>`, or `/<slug>` for an article at
 * the site root. Articles are under `/news/` unless the site sets
 * `"news": { "articlesAtSiteRoot": true }` in `config.json`; an article's
 * `at_site_root: true | false` front matter wins over the site setting.
 *
 * At the site root, the article is shown when no page has that name, and
 * `/news/<slug>` forwards to `/<slug>`.
 */
export function articleAddress(article: Pick<ArticleSummary, "slug" | "atSiteRoot">): string {
  return article.atSiteRoot ? `/${article.slug}` : `/news/${article.slug}`;
}
