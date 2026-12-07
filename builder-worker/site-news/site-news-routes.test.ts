import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFrontMatter } from "../../site-renderer/markdown/read-front-matter";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const NEWS_CONTRIBUTOR = "news@example.org";

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(NEWS_CONTRIBUTOR, "news-contributor");
});

afterAll(() => builderPlatform.dispose());

function createArticle(memberEmail: string, siteId: string, article: { title: string; slug: string }) {
  return builderPlatform.sendJsonAs(memberEmail, "POST", `/api/builder/sites/${siteId}/news`, article);
}

describe("a site's news", () => {
  it("creates an article with starter front matter, live for a news contributor", async () => {
    await builderPlatform.createSiteAs(ADMIN, "news-site");

    const response = await createArticle(NEWS_CONTRIBUTOR, "news-site", { title: 'School "Open Day"', slug: "open-day" });

    expect(await response.json()).toEqual({ ok: true, slug: "open-day", path: "pages/news/open-day.md", draftVersion: null });
    const articleResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/news-site/files/pages/news/open-day.md");
    const { frontMatter } = readFrontMatter(await articleResponse.text());
    expect(frontMatter).toMatchObject({ title: 'School "Open Day"', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), description: "" });
  });

  it("lists the articles' files", async () => {
    await builderPlatform.createSiteAs(ADMIN, "news-list");
    await createArticle(ADMIN, "news-list", { title: "Fresh", slug: "fresh" });
    const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/news-list/news");
    const { items } = await response.json<{ items: { slug: string; path: string }[] }>();
    expect(items.map((article) => article.slug)).toEqual(["example-update", "fresh", "welcome"]);
    expect(items[1]).toMatchObject({ path: "pages/news/fresh.md", contentHash: expect.stringMatching(/^[0-9a-f]{32}$/) });
  });

  it("never replaces an article, takes new ones on a locked site, and checks the slug", async () => {
    await builderPlatform.createSiteAs(ADMIN, "news-rules");
    expect((await createArticle(NEWS_CONTRIBUTOR, "news-rules", { title: "Welcome again", slug: "welcome" })).status).toBe(409);
    expect((await createArticle(NEWS_CONTRIBUTOR, "news-rules", { title: "Bad", slug: "Not A Slug" })).status).toBe(400);
    expect((await createArticle(NEWS_CONTRIBUTOR, "news-rules", { title: " ", slug: "blank-title" })).status).toBe(400);
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/news-rules/lock", { method: "POST" });
    expect((await createArticle(NEWS_CONTRIBUTOR, "news-rules", { title: "Still news", slug: "still-news" })).status).toBe(200);
  });
});
