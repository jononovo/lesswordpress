/**
 * Markdown pages: `pages/<path>.md` is a page at `/<path>` (a folder's
 * `index.md` at the folder's address), drawn in the page template its front
 * matter or the site's config names. The docs-menu module lists them as a
 * tree of folders.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { docsMenu } from "../modules/docs-menu";
import { buildDocsMenuTree } from "../modules/docs-menu-tree";
import { openSiteToRender } from "../site-config";
import { renderSitePage } from "../site-html/render-site-page";
import { listMarkdownPages } from "./markdown-pages";

const DOCS_TEMPLATE =
  '<aside class="docs-side">Menu</aside><main class="docs-body"><div data-slot="page-body"></div></main>';

const openSite = (files: Record<string, string>) => openSiteToRender(createInMemorySiteFolder(files));

async function renderedMarkup(files: Record<string, string>, pagePath: string): Promise<string | null> {
  return (await renderSitePage(await openSite(files), pagePath))?.html ?? null;
}

describe("markdown pages", () => {
  it("draws a markdown page on its own when no template is set, titled from its front matter", async () => {
    const files = {
      "pages/guide/install.md": "---\ntitle: Installing\ndescription: How to install.\n---\n\n# Install\n\nRun the installer.\n",
    };
    const result = await renderSitePage(await openSite(files), "guide/install");
    expect(result?.title).toBe("Installing");
    expect(result?.description).toBe("How to install.");
    expect(result?.html).toContain("<h1>Install</h1>");
    expect(result?.html).toContain("<p>Run the installer.</p>");
  });

  it("takes the title from the first heading when the front matter has none", async () => {
    const result = await renderSitePage(
      await openSite({ "pages/faq.md": "```\n# not a heading\n```\n\n# Common `questions`\n" }),
      "faq",
    );
    expect(result?.title).toBe("Common questions");
  });

  it("draws a folder's index.md at the folder's address", async () => {
    expect(await renderedMarkup({ "pages/guide/index.md": "# The guide\n" }, "guide")).toContain("<h1>The guide</h1>");
  });

  it("lets an HTML page with the same address win", async () => {
    expect(
      await renderedMarkup(
        {
          "pages/about.html": "<html><head><title>About</title></head><body><p>HTML page</p></body></html>",
          "pages/about.md": "# Markdown page\n",
        },
        "about",
      ),
    ).toContain("HTML page");
  });

  it("leaves news articles to the news pages", async () => {
    expect(
      await renderedMarkup({ "pages/news/hello.md": "---\ntitle: Hello\ndate: 2026-12-07\n---\n\nAn article.\n" }, "news/hello"),
    ).toBeNull();
  });

  it("draws markdown pages in the site's markdownPages.pageTemplate", async () => {
    expect(
      await renderedMarkup(
        {
          "config.json": JSON.stringify({ markdownPages: { pageTemplate: "docs" } }),
          "page-templates/docs.html": DOCS_TEMPLATE,
          "pages/guide/install.md": "# Install\n",
        },
        "guide/install",
      ),
    ).toMatch(/^<aside class="docs-side">Menu<\/aside><main class="docs-body">[\s\S]*<h1>Install<\/h1>[\s\S]*<\/main>$/);
  });

  it("lets a page's page_template front matter win over the site's", async () => {
    expect(
      await renderedMarkup(
        {
          "config.json": JSON.stringify({ markdownPages: { pageTemplate: "docs" } }),
          "page-templates/docs.html": DOCS_TEMPLATE,
          "page-templates/wide.html": '<div class="wide"><div data-slot="page-body"></div></div>',
          "pages/overview.md": "---\npage_template: wide\n---\n\n# Overview\n",
        },
        "overview",
      ),
    ).toMatch(/^<div class="wide">[\s\S]*<h1>Overview<\/h1>[\s\S]*<\/div>$/);
  });

  it("treats a page whose template is missing as not found, like an HTML page", async () => {
    expect(
      await renderedMarkup(
        { "config.json": JSON.stringify({ markdownPages: { pageTemplate: "docs" } }), "pages/guide/install.md": "# Install\n" },
        "guide/install",
      ),
    ).toBeNull();
  });
});

describe("docs menu", () => {
  const DOCS_SITE = {
    "pages/index.md": "---\ntitle: Home\n---\n",
    "pages/getting-started/index.md": "---\ntitle: Getting started\norder: 1\n---\n",
    "pages/getting-started/install.md": "---\ntitle: Install\norder: 2\n---\n",
    "pages/getting-started/sign-up.md": "---\ntitle: Sign up\norder: 1\n---\n",
    "pages/reference/api.md": "# API\n",
    "pages/faq.md": "---\ntitle: FAQ\norder: 9\n---\n",
    "pages/news/hello.md": "---\ntitle: Hello\ndate: 2026-12-07\n---\n",
    "pages/contact.html": "<p>Contact</p>",
  };

  it("builds folders from the markdown pages: home first, then by order, then by title", async () => {
    const entries = buildDocsMenuTree(await listMarkdownPages(await openSite(DOCS_SITE)));
    expect(entries.map((entry) => (entry.kind === "page" ? entry.title : `${entry.title}/`))).toEqual([
      "Home",
      "Getting started/",
      "FAQ",
      "Reference/",
    ]);
    const gettingStarted = entries[1]!;
    expect(gettingStarted.kind === "folder" && gettingStarted.pagePath).toBe("getting-started");
    expect(gettingStarted.kind === "folder" && gettingStarted.entries.map((entry) => entry.title)).toEqual([
      "Sign up",
      "Install",
    ]);
  });

  it("lists one folder, its own page first, with data-folder", async () => {
    const entries = buildDocsMenuTree(await listMarkdownPages(await openSite(DOCS_SITE)), "getting-started");
    expect(entries.map((entry) => entry.title)).toEqual(["Getting started", "Sign up", "Install"]);
  });

  it("marks the page being shown and opens only the folder holding it", async () => {
    const markup = await docsMenu.renderHtml(
      { heading: "Guides" },
      { site: await openSite(DOCS_SITE), pagePath: "getting-started/install" },
    );
    expect(markup).toContain('<nav class="site-docs-menu" aria-label="Guides">');
    expect(markup).toContain(
      '<a class="site-docs-menu-link" href="/getting-started/install" aria-current="page">Install</a>',
    );
    expect(markup).toContain('<a class="site-docs-menu-link" href="/">Home</a>');
    expect(markup).toMatch(
      /<details open>\s*<summary class="site-docs-menu-folder-title"><a class="site-docs-menu-link" href="\/getting-started">Getting started<\/a>/,
    );
    expect(markup).toContain('<details><summary class="site-docs-menu-folder-title"><span>Reference</span></summary>');
    expect(markup).not.toContain("Hello");
    expect(markup).not.toContain("Contact");
  });
});
