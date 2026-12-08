import { listNewsArticles } from "../../site-renderer/news/news-articles";
import { openSiteToRender } from "../../site-renderer/site-config";
import { siteVersionFolder } from "../site-files/site-version-folder";

/** An article file as the news API lists it. */
interface NewsArticleFile {
  slug: string;
  path: string;
  contentHash: string;
}

/** An article on the News screen. One without a title and date in its front matter is listed by its slug and flagged. */
interface NewsArticleListing {
  slug: string;
  path: string;
  title: string;
  date: string;
  author?: string;
  /** It has a title and date, so it's on the site's news index. */
  valid: boolean;
}

/**
 * The articles as hosted's News screen lists them, read with the site
 * renderer's own rules: those on the news index newest first, then the
 * ones it leaves out, so they can be found and fixed.
 */
export async function readNewsArticleList(articleFiles: readonly NewsArticleFile[]): Promise<NewsArticleListing[]> {
  const indexedArticles = await listNewsArticles(await openSiteToRender(siteVersionFolder(articleFiles, new Map())));
  const indexedSlugs = new Set(indexedArticles.map((article) => article.slug));
  const articlePathsBySlug = new Map(articleFiles.map((articleFile) => [articleFile.slug, articleFile.path]));
  return [
    ...indexedArticles.map(({ slug, title, date, author }) => ({ slug, path: articlePathsBySlug.get(slug)!, title, date, author, valid: true })),
    ...articleFiles
      .filter((articleFile) => !indexedSlugs.has(articleFile.slug))
      .map(({ slug, path }) => ({ slug, path, title: slug, date: "", valid: false })),
  ];
}
