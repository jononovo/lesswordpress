import { describe, expect, it, vi } from "vitest";
import { readNewsArticleList } from "./news-article-list";

const { articleTextsByHash } = vi.hoisted(() => ({
  articleTextsByHash: new Map([
    ["older-hash", '---\ntitle: "Older news"\ndate: "2026-03-01"\n---\nBody.'],
    ["newer-hash", '---\ntitle: "Newer news"\ndate: "2026-11-30"\nauthor: Thandi Mokoena\n---\nBody.'],
    ["draft-hash", "---\ntitle: No date yet\n---\nBody."],
    ["broken-hash", "---\ntitle: [unclosed\n---\nBody."],
  ]),
}));

vi.mock("../site-files/site-file-requests", () => ({
  requestSiteFileContent: async (contentHash: string) => new TextEncoder().encode(articleTextsByHash.get(contentHash)),
}));

const articleFile = (slug: string, contentHash: string) => ({ slug, path: `pages/news/${slug}.md`, contentHash });

describe("the News screen's article list", () => {
  it("lists the articles on the news index newest first, then those it leaves out, by slug", async () => {
    const articleList = await readNewsArticleList([
      articleFile("broken", "broken-hash"),
      articleFile("draft", "draft-hash"),
      articleFile("newer", "newer-hash"),
      articleFile("older", "older-hash"),
    ]);

    expect(articleList).toEqual([
      { slug: "newer", path: "pages/news/newer.md", title: "Newer news", date: "2026-11-30", author: "Thandi Mokoena", valid: true },
      { slug: "older", path: "pages/news/older.md", title: "Older news", date: "2026-03-01", author: undefined, valid: true },
      { slug: "broken", path: "pages/news/broken.md", title: "broken", date: "", valid: false },
      { slug: "draft", path: "pages/news/draft.md", title: "draft", date: "", valid: false },
    ]);
  });
});
