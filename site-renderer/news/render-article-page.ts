import { renderSiteMarkdown } from "../markdown/render-site-markdown";
import type { SiteToRender } from "../site-config";
import { slotNamesIn } from "../site-html/page-template";
import { renderSiteHtml } from "../site-html/render-site-html";
import { articleAddress } from "./article-address";
import { formatArticleDate } from "./article-date";
import { substituteArticleTemplateTokens } from "./article-template-tokens";
import type { Article } from "./news-articles";

/**
 * An article's page is the site's own wrapper,
 * `pages/news_article_template.html`, with `{{token}}` substitution for
 * `title`, `date`, `date_iso`, `author`, `author_suffix`, `description`,
 * `thumbnail` and `back_url`, and the article's markdown in place of
 * `<div data-slot="news-body"></div>`.
 */
const ARTICLE_TEMPLATE_PATH = "pages/news_article_template.html";
const ARTICLE_BODY_SLOT = "news-body";

/**
 * The article page's HTML, or null when the page doesn't exist: the site
 * has no article template, or its template has no body slot.
 */
export async function renderArticlePage(site: SiteToRender, article: Article): Promise<string | null> {
  const templateHtml = await site.folder.readTextFile(ARTICLE_TEMPLATE_PATH);
  if (!templateHtml || !slotNamesIn(templateHtml).has(ARTICLE_BODY_SLOT)) return null;

  const substituted = substituteArticleTemplateTokens(templateHtml, {
    title: article.title,
    date: formatArticleDate(article.date),
    date_iso: article.date,
    author: article.author ?? "",
    // " · Author Name" for a byline after the date, or nothing without an author.
    author_suffix: article.author ? ` · ${article.author}` : "",
    description: article.description ?? "",
    thumbnail: article.thumbnail ?? "",
    back_url: "/news",
  });
  return renderSiteHtml(site, substituted, articleAddress(article).slice(1), {
    [ARTICLE_BODY_SLOT]: renderSiteMarkdown(article.body),
  });
}
