import { escapeHtml } from "../html-writing";
import { articleAddress } from "../news/article-address";
import { formatArticleDate } from "../news/article-date";
import { listNewsArticles, type ArticleSummary } from "../news/news-articles";
import type { SiteModule } from "./site-module";

/**
 * The site's articles as cards, newest first, drawn when the site is built:
 *
 *   <div data-module="news-list" data-heading="Latest" data-limit="10"></div>
 *
 * `data-limit` defaults to 10, kept to 1–50. Articles without a title and
 * date are left out, like on the news pages. With no articles the list is
 * left out too; the page decides whether to say so. The cards' look is in
 * the shared `news.css` (`.site-news-cards`, `.site-news-card*`).
 */
export const newsList: SiteModule = {
  id: "news-list",
  async renderHtml(attrs, { site }) {
    const limit = Math.max(1, Math.min(50, Number(attrs.limit ?? "10")));
    const articles = (await listNewsArticles(site)).slice(0, limit);
    const heading = attrs.heading ?? "";
    return (
      `<section class="site-news-cards-wrap">` +
      (heading ? `<h3 class="site-news-cards-heading">${escapeHtml(heading)}</h3>` : "") +
      (articles.length === 0 ? "" : `<ul class="site-news-cards">${articles.map(newsCardHtml).join("")}</ul>`) +
      `</section>`
    );
  },
};

function newsCardHtml(article: ArticleSummary): string {
  return (
    `<li class="site-news-card"><a class="site-news-card-link" href="${escapeHtml(articleAddress(article))}">` +
    `<span class="site-news-card-thumb">${article.thumbnail ? `<img src="${escapeHtml(article.thumbnail)}" alt="">` : ""}</span>` +
    `<span class="site-news-card-body">` +
    `<span class="site-news-card-title">${escapeHtml(article.title)}</span>` +
    `<span class="site-news-card-meta"><time datetime="${escapeHtml(article.date)}">${escapeHtml(formatArticleDate(article.date))}</time>` +
    (article.author
      ? `<span class="site-news-card-sep"> · </span><span class="site-news-card-author">${escapeHtml(article.author)}</span>`
      : "") +
    `</span>` +
    (article.description ? `<span class="site-news-card-desc">${escapeHtml(article.description)}</span>` : "") +
    `</span></a></li>`
  );
}
