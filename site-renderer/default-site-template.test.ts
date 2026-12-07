import { describe, expect, it } from "vitest";
import { DEFAULT_SITE_TEMPLATE_FILES } from "../site-templates/default-site-template";
import { buildStaticSiteFiles } from "./build-static-site-files";
import { createInMemorySiteFolder } from "./in-memory-site-folder";

describe("the default site template", () => {
  it("builds every page with no missing module or section", async () => {
    const staticSiteFiles = await buildStaticSiteFiles(createInMemorySiteFolder(DEFAULT_SITE_TEMPLATE_FILES));

    const pageFilePaths = [...staticSiteFiles.keys()].filter((sitePath) => sitePath.endsWith(".html")).sort();
    expect(pageFilePaths).toEqual([
      "404.html",
      "contact.html",
      "index.html",
      "news.html",
      "news/example-update.html",
      "news/welcome.html",
      "news_article_template.html",
      "team.html",
    ]);
    for (const pageFilePath of pageFilePaths) {
      const pageHtml = String(staticSiteFiles.get(pageFilePath));
      expect(pageHtml, pageFilePath).not.toContain("site-module-missing");
      expect(pageHtml, pageFilePath).not.toContain("site-section-missing");
    }
  });
});
