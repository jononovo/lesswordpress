import { describe, expect, it } from "vitest";
import { buildStaticSiteFiles } from "./build-static-site-files";
import { createInMemorySiteFolder } from "./in-memory-site-folder";

const DEFAULT_SITE_TEMPLATE_FOLDER = "../site-templates/default/";

const defaultSiteTemplateFiles = import.meta.glob<string>("../site-templates/default/**/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("the default site template", () => {
  it("builds every page with no missing module or section", async () => {
    const staticSiteFiles = await buildStaticSiteFiles(
      createInMemorySiteFolder(
        Object.fromEntries(
          Object.entries(defaultSiteTemplateFiles).map(([templateFilePath, templateFileContent]) => [
            templateFilePath.slice(DEFAULT_SITE_TEMPLATE_FOLDER.length),
            templateFileContent,
          ]),
        ),
      ),
    );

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
