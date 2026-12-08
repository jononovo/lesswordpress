import { parseResponse } from "hono/client";
import { Eye, FileWarning, Pencil } from "lucide-react";
import { Link } from "react-router";
import { canWriteFilePath } from "../../builder-worker/role-permissions/role-capability-checks";
import { builderApiClient } from "../builder-api/builder-api-client";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Notice } from "../builder-ui/Notice";
import { useOpenSite } from "../open-site/open-site-context";
import { SiteLockedBanner } from "../open-site/SiteLockedBanner";
import { NewArticleButton } from "./NewArticleButton";

/** The site's articles with their front matter, which the renderer's news rules read, loaded with this screen. */
async function loadSiteNewsArticles(siteId: string) {
  const { items: articleFiles } = await parseResponse(builderApiClient.sites[":siteId"].news.$get({ param: { siteId } }));
  const { readNewsArticleList } = await import("./news-article-list");
  return readNewsArticleList(articleFiles);
}

/**
 * Hosted's News screen: every article in `pages/news/` with its title,
 * date and author, and "New article". Edit opens the article in Files;
 * View opens it there in Preview, so an article can be checked before
 * it's live. Articles without a title and date are listed and flagged,
 * as the site's news index leaves them out.
 */
export function SiteNewsPage() {
  const { site, signedInMember } = useOpenSite();
  const siteLocked = site.lockedAt !== null;
  const newsArticles = useBuilderApiData(() => loadSiteNewsArticles(site.id), site.id);
  // The API checks a new article's path, which is under pages/news/.
  const canCreateArticles = canWriteFilePath(signedInMember.role, "pages/news/", { siteLocked });
  const articleFileAddress = (articlePath: string) => `/sites/${site.id}/files?path=${encodeURIComponent(articlePath)}`;
  const articles = newsArticles.data;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {siteLocked && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2">
          <SiteLockedBanner />
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold leading-tight">News</h1>
            <p className="text-sm text-neutral-500">
              Markdown articles under <code>pages/news/</code>. New articles are allowed even when the site is locked.
            </p>
          </div>
          {canCreateArticles && <NewArticleButton />}
        </div>

        <div className="mb-4 rounded border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
          See <code>docs/pages/news-and-blog/writing-articles.md</code> in the repo for the full markdown + front-matter cheat sheet.
        </div>

        {newsArticles.loadError && <Notice tone="error">{newsArticles.loadError}</Notice>}
        {articles?.length === 0 && (
          <Notice tone="info" title="No articles yet">
            Click <strong>New article</strong> to create your first one.
          </Notice>
        )}
        {articles && articles.length > 0 && (
          <div className="overflow-hidden rounded border border-neutral-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Author</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {articles.map((article) => (
                  <tr key={article.slug} className="border-t border-neutral-100 hover:bg-neutral-50">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {!article.valid && (
                          <span
                            title="Missing required front matter (title + date). Won't appear on the public news index."
                            className="text-amber-500"
                          >
                            <FileWarning className="h-4 w-4" />
                          </span>
                        )}
                        <span className="font-medium">{article.title}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-neutral-400">{article.slug}.md</div>
                    </td>
                    <td className="px-3 py-2 text-neutral-700">{article.date || <span className="text-neutral-400">—</span>}</td>
                    <td className="px-3 py-2 text-neutral-700">{article.author ?? <span className="text-neutral-400">—</span>}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <Link to={articleFileAddress(article.path)} className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:underline">
                          <Pencil className="h-3 w-3" />
                          Edit
                        </Link>
                        {article.valid && (
                          <Link
                            to={`${articleFileAddress(article.path)}&view=preview`}
                            className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:underline"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
