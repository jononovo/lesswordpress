/**
 * A site folder built into the files a static host serves: a page per
 * address (news at the site root or under /news), the not-found page,
 * Cloudflare's `_redirects`, the public files and the shared assets.
 */
import { describe, expect, it } from "vitest";
import { buildStaticSiteFiles, renderStaticSiteFiles } from "./build-static-site-files";
import { createInMemorySiteFolder } from "./in-memory-site-folder";

const CONFIG = {
  id: "acme",
  displayName: "Acme",
  meta: { defaultTitle: "Acme Home", titleTemplate: "%s · Acme", defaultDescription: "Acme default.", ogImage: "/images/og.jpg" },
  brand: { logo: { favicon: "/images/icon.png" } },
  theme: { colors: { primary: "#123456" } },
  tracking: { gaId: "G-TEST1", gtagIds: ["AW-2", "G-TEST1", "bad id"] },
  redirects: {
    "/old": "/about",
    "/about": "/elsewhere",
    "/1hour/": "https://example.com/1",
    "/news/moved": "/about",
    "/needs-template": "/about",
  },
};

const SITE_FILES: Record<string, string | Uint8Array> = {
  "styles.css": ".acme { color: red; }",
  "header.html": '<header><a href="/">Acme</a></header>',
  "footer.html": "<footer>Footer</footer>",
  "pages/index.html": "<html><head><title>Welcome</title></head><body><h1>Home</h1></body></html>",
  "pages/about.html":
    '<html><head><title>About us</title><meta name="description" content="About Acme."></head><body><p>About</p></body></html>',
  "pages/guide/index.md": "# Guide\n",
  "pages/needs-template.html": '<html><head><meta name="page-template" content="missing"></head><body><p>Hi</p></body></html>',
  "pages/news.html": '<h1>News</h1><div data-module="news-list"></div>',
  "pages/news_article_template.html":
    '<html><head><title>{{title}}</title></head><body><h1>{{title}}</h1><div data-slot="news-body"></div></body></html>',
  "pages/news/under-news.md": "---\ntitle: Under news\ndate: 2026-01-02\n---\nBody one\n",
  "pages/news/at-root.md":
    "---\ntitle: At root\ndate: 2026-01-03\nat_site_root: true\ndescription: Root article.\n---\nBody two\n",
  "images/logo one.png": new Uint8Array([1, 2, 3]),
  "downloads/Club Kit.pdf": new Uint8Array([4, 5]),
  "resources/brand.md": "# Brand\n",
};

function buildSite(config: object = CONFIG) {
  return buildStaticSiteFiles(createInMemorySiteFolder({ "config.json": JSON.stringify(config), ...SITE_FILES }));
}

const htmlFile = (files: Map<string, string | Uint8Array>, path: string) => files.get(path) as string;

describe("static site files", () => {
  it("writes a page for each address the site has content at, and the not-found page", async () => {
    const files = await buildSite();
    expect([...files.keys()].filter((path) => path.endsWith(".html")).sort()).toEqual([
      "404.html",
      "about.html",
      "at-root.html",
      "guide.html",
      "index.html",
      "news.html",
      "news/under-news.html",
      "news_article_template.html",
    ]);
  });

  it("draws each page inside the site shell, with hosted's head", async () => {
    const home = htmlFile(await buildSite(), "index.html");
    expect(home).toMatch(/^<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">/);
    expect(home).toContain('<link rel="stylesheet" href="/shared-assets/tailwind-base.css">');
    expect(home).toContain("<title>Welcome</title>");
    expect(home).toContain('<meta name="description" content="Acme default.">');
    expect(home).toContain('<meta property="og:title" content="Welcome">');
    expect(home).toContain('<meta property="og:image" content="/images/og.jpg">');
    expect(home).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(home).toContain('<link rel="icon" href="/images/icon.png">');
    expect(home).toContain('<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST1"></script>');
    expect(home).toContain("gtag('config', 'G-TEST1');\ngtag('config', 'AW-2');</script>");
    expect(home).toContain('<script type="module" src="/shared-assets/site-forms.js"></script>');
    expect(home).toContain(
      '<body class="min-h-screen bg-neutral-50 text-neutral-900 antialiased"><div class="site-shell" style="--site-color-primary:#123456">' +
        '<link rel="stylesheet" href="/shared-assets/styles.base.css" data-source="base">' +
        '<link rel="stylesheet" href="/shared-assets/news.css" data-source="news">' +
        '<style data-source="site">.acme { color: red; }</style>' +
        '<header><a href="/">Acme</a></header><main class="site-main"><h1>Home</h1></main><footer>Footer</footer>' +
        '<dialog class="site-video-dialog">',
    );
    expect(home).toMatch(/<\/dialog><\/div><\/body><\/html>$/);
  });

  it("titles pages as hosted does: the home page's as written, others in the title template", async () => {
    const files = await buildSite();
    const title = (path: string) => /<title>(.*)<\/title>/.exec(htmlFile(files, path))?.[1];
    expect(title("about.html")).toBe("About us · Acme");
    expect(htmlFile(files, "about.html")).toContain('<meta name="description" content="About Acme.">');
    expect(title("guide.html")).toBe("Guide · Acme");
    expect(title("news.html")).toBe("News · Acme · Acme");
    expect(title("news/under-news.html")).toBe("Under news · Acme · Acme");
    expect(title("at-root.html")).toBe("At root · Acme · Acme");
    expect(htmlFile(files, "at-root.html")).toContain('<meta name="description" content="Root article.">');
  });

  it("puts articles at the site root or under /news, and lists them on the news page", async () => {
    const files = await buildSite();
    expect(htmlFile(files, "news.html")).toMatch(/href="\/at-root".*href="\/news\/under-news"/s);
    expect(htmlFile(files, "news/under-news.html")).toContain("<h1>Under news</h1>");

    const allAtRoot = await buildSite({ ...CONFIG, news: { articlesAtSiteRoot: true } });
    expect(allAtRoot.has("under-news.html")).toBe(true);
    expect(allAtRoot.has("news/under-news.html")).toBe(false);
    expect(allAtRoot.get("_redirects")).toContain("/news/under-news /under-news 307\n");
  });

  it("writes Cloudflare redirects: article forwards, then the redirect list where the site has no content", async () => {
    expect((await buildSite()).get("_redirects")).toBe(
      "/news/at-root /at-root 307\n" +
        "/news/at-root/ /at-root 307\n" +
        "/old /about 308\n" +
        "/old/ /about 308\n" +
        "/1hour https://example.com/1 308\n" +
        "/1hour/ https://example.com/1 308\n" +
        "/news/moved /about 308\n" +
        "/news/moved/ /about 308\n" +
        "/needs-template /about 308\n" +
        "/needs-template/ /about 308\n",
    );
  });

  it("writes the not-found page hosted shows, without the site shell", async () => {
    const notFound = htmlFile(await buildSite(), "404.html");
    expect(notFound).toContain("<title>404: This page could not be found.</title>");
    expect(notFound).toContain('<meta name="robots" content="noindex">');
    expect(notFound).toContain('<meta property="og:title" content="Acme Home">');
    expect(notFound).toContain(">This page could not be found.</h2>");
    expect(notFound).not.toContain("site-shell");
  });

  it("draws the pages, redirects and shared assets without reading the public folders", async () => {
    const siteFolder = createInMemorySiteFolder({ "config.json": JSON.stringify(CONFIG), ...SITE_FILES });
    const isPublicFilePath = (path: string) => /^(images|downloads)\//.test(path);
    const publicFileReads: string[] = [];
    const rendered = await renderStaticSiteFiles({
      listFilePaths: siteFolder.listFilePaths,
      readTextFile: async (path) => {
        if (isPublicFilePath(path)) publicFileReads.push(path);
        return siteFolder.readTextFile(path);
      },
      readBinaryFile: async (path) => {
        if (isPublicFilePath(path)) publicFileReads.push(path);
        return siteFolder.readBinaryFile(path);
      },
    });
    const built = await buildStaticSiteFiles(siteFolder);
    expect(publicFileReads).toEqual([]);
    expect([...rendered.keys()].sort()).toEqual([...built.keys()].filter((path) => !isPublicFilePath(path)).sort());
    expect(rendered.get("index.html")).toBe(built.get("index.html"));
  });

  it("copies images and downloads to the same addresses, and adds the shared assets", async () => {
    const files = await buildSite();
    expect(files.get("images/logo one.png")).toEqual(new Uint8Array([1, 2, 3]));
    expect(files.get("downloads/Club Kit.pdf")).toEqual(new Uint8Array([4, 5]));
    expect(files.has("resources/brand.md")).toBe(false);
    expect(files.has("config.json")).toBe(false);
    expect([...files.keys()].filter((path) => path.startsWith("shared-assets/")).sort()).toEqual([
      "shared-assets/news.css",
      "shared-assets/site-carousel.js",
      "shared-assets/site-forms.js",
      "shared-assets/site-video.js",
      "shared-assets/styles.base.css",
      "shared-assets/tailwind-base.css",
      "shared-assets/youtube-video-addresses.js",
    ]);
  });
});
