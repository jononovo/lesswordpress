/**
 * Article addresses: `/news/<slug>` by default, `/<slug>` when the site
 * turns on `news.articlesAtSiteRoot`, and an article's `at_site_root`
 * front matter wins over the site setting either way.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { openSiteToRender } from "../site-config";
import { articleAddress } from "./article-address";
import { getSiteRootArticle, listNewsArticles } from "./news-articles";

function articleFile(slug: string, extraFrontMatter = ""): [string, string] {
  return [`pages/news/${slug}.md`, `---\ntitle: "${slug}"\ndate: "2026-01-01"\n${extraFrontMatter}---\nBody\n`];
}

const ARTICLES = Object.fromEntries([
  articleFile("plain"),
  articleFile("pinned-to-root", "at_site_root: true\n"),
  articleFile("pinned-to-news", "at_site_root: false\n"),
]);

const siteWithArticlesUnderNews = () => openSiteToRender(createInMemorySiteFolder({ "config.json": "{}", ...ARTICLES }));
const siteWithArticlesAtRoot = () =>
  openSiteToRender(
    createInMemorySiteFolder({
      "config.json": JSON.stringify({ news: { articlesAtSiteRoot: true } }),
      ...ARTICLES,
      "pages/news/no-front-matter.md": "Just a body\n",
    }),
  );

async function addressesBySlug(site: Awaited<ReturnType<typeof openSiteToRender>>) {
  return Object.fromEntries((await listNewsArticles(site)).map((article) => [article.slug, articleAddress(article)]));
}

describe("article addresses", () => {
  it("articles are under /news/ unless the article says otherwise", async () => {
    expect(await addressesBySlug(await siteWithArticlesUnderNews())).toEqual({
      plain: "/news/plain",
      "pinned-to-root": "/pinned-to-root",
      "pinned-to-news": "/news/pinned-to-news",
    });
  });

  it("the site setting puts articles at the site root, and an article can opt out", async () => {
    expect(await addressesBySlug(await siteWithArticlesAtRoot())).toEqual({
      plain: "/plain",
      "pinned-to-root": "/pinned-to-root",
      "pinned-to-news": "/news/pinned-to-news",
    });
  });

  it("the site-root lookup finds only site-root articles, by a one-segment path", async () => {
    const atRoot = await siteWithArticlesAtRoot();
    expect((await getSiteRootArticle(atRoot, ["plain"]))?.slug).toBe("plain");
    expect(await getSiteRootArticle(atRoot, ["pinned-to-news"])).toBeNull();
    expect(await getSiteRootArticle(atRoot, ["news", "plain"])).toBeNull();
    expect(await getSiteRootArticle(atRoot, ["missing"])).toBeNull();
    expect(await getSiteRootArticle(await siteWithArticlesUnderNews(), ["plain"])).toBeNull();
  });

  it("lists articles newest first, leaving out ones without a title and date", async () => {
    const site = await openSiteToRender(
      createInMemorySiteFolder({
        "pages/news/older.md": "---\ntitle: Older\ndate: 2025-03-01\n---\n",
        "pages/news/newer.md": "---\ntitle: Newer\ndate: 2026-03-01\n---\n",
        "pages/news/undated.md": "---\ntitle: Undated\n---\n",
        "pages/news/Bad_Slug.md": "---\ntitle: Bad\ndate: 2026-01-01\n---\n",
      }),
    );
    expect((await listNewsArticles(site)).map((article) => [article.slug, article.date])).toEqual([
      ["newer", "2026-03-01"],
      ["older", "2025-03-01"],
    ]);
  });
});
