import { readFrontMatter, type MarkdownFileParts } from "../markdown/read-front-matter";
import type { SiteToRender } from "../site-config";
import { isValidArticleSlug } from "./article-slug";

/**
 * News articles: one markdown file per article, `pages/news/<slug>.md`,
 * front matter then body. `title` and `date` are required for an article
 * to exist; the other fields are optional. Unknown fields are ignored.
 */
export const NEWS_ARTICLES_FOLDER = "pages/news";

export interface ArticleFrontMatter {
  title: string;
  /** YYYY-MM-DD, for sorting and display. */
  date: string;
  description?: string;
  author?: string;
  /** Root-relative image path, typically `/images/<file>`. */
  thumbnail?: string;
}

export interface ArticleSummary extends ArticleFrontMatter {
  /** File name without `.md`: `spring-fundraiser` for `pages/news/spring-fundraiser.md`. */
  slug: string;
  /**
   * Served at `/<slug>` instead of `/news/<slug>`: the article's
   * `at_site_root` front matter, else the site's `news.articlesAtSiteRoot`
   * setting in `config.json`. See `article-address.ts`.
   */
  atSiteRoot: boolean;
}

export interface Article extends ArticleSummary {
  /** The markdown after the front matter. */
  body: string;
}

/**
 * Every article on the site, newest first; articles with the same date in
 * file name order. Articles without a title and date in their front
 * matter, or whose front matter can't be read, are left out.
 */
export async function listNewsArticles(site: SiteToRender): Promise<ArticleSummary[]> {
  const articles: ArticleSummary[] = [];
  for (const path of await listedArticlePaths(site)) {
    const slug = path.slice(NEWS_ARTICLES_FOLDER.length + 1, -".md".length);
    if (!isValidArticleSlug(slug)) continue;
    const article = await readArticleFile(site, slug, path);
    if (article) articles.push(article);
  }
  articles.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return articles;
}

/** The article with this slug, or null when there is none. */
export async function getNewsArticle(site: SiteToRender, slug: string): Promise<Article | null> {
  if (!isValidArticleSlug(slug)) return null;
  return readArticleFile(site, slug, `${NEWS_ARTICLES_FOLDER}/${slug}.md`);
}

/**
 * The article served at the site root under a one-segment address
 * (`/csw2021`), if there is one. Callers ask only after no page matched,
 * so a page with the same name wins.
 */
export async function getSiteRootArticle(site: SiteToRender, pathSegments: string[]): Promise<Article | null> {
  if (pathSegments.length !== 1) return null;
  const article = await getNewsArticle(site, pathSegments[0]!);
  return article?.atSiteRoot ? article : null;
}

/** The `.md` files in `pages/news/`, in the order hosted LessWordPress lists them. */
async function listedArticlePaths(site: SiteToRender): Promise<string[]> {
  const paths = await site.folder.listFilePaths(NEWS_ARTICLES_FOLDER);
  return paths.filter((path) => path.endsWith(".md")).sort((a, b) => a.localeCompare(b));
}

async function readArticleFile(site: SiteToRender, slug: string, path: string): Promise<Article | null> {
  const raw = await site.folder.readTextFile(path);
  if (!raw) return null;
  let parts: MarkdownFileParts;
  try {
    parts = readFrontMatter(raw);
  } catch {
    return null;
  }
  const frontMatter = pickArticleFrontMatter(parts.frontMatter);
  if (!frontMatter) return null;
  return { ...frontMatter, slug, atSiteRoot: isAtSiteRoot(site, parts.frontMatter), body: parts.body };
}

function pickArticleFrontMatter(data: Record<string, unknown>): ArticleFrontMatter | null {
  const title = typeof data.title === "string" ? data.title.trim() : "";
  // Quoted dates ("2026-05-03") stay as written; unquoted YAML dates are
  // read as dates and written back as YYYY-MM-DD.
  let date = "";
  if (typeof data.date === "string") {
    date = data.date.trim();
  } else if (data.date instanceof Date && !isNaN(data.date.getTime())) {
    date = data.date.toISOString().slice(0, 10);
  }
  if (!title || !date) return null;
  const frontMatter: ArticleFrontMatter = { title, date };
  if (typeof data.description === "string") frontMatter.description = data.description.trim();
  if (typeof data.author === "string") frontMatter.author = data.author.trim();
  if (typeof data.thumbnail === "string") frontMatter.thumbnail = data.thumbnail.trim();
  return frontMatter;
}

/** The article's `at_site_root` front matter when it is `true` or `false`, else the site's setting. */
function isAtSiteRoot(site: SiteToRender, data: Record<string, unknown>): boolean {
  return typeof data.at_site_root === "boolean" ? data.at_site_root : site.config?.news?.articlesAtSiteRoot === true;
}
