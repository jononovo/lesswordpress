// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true,"enableIframePageLoading":true}}
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInMemorySiteFolder } from "../../site-renderer/in-memory-site-folder";
import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import { drawOfflineSiteViewer } from "./offline-site-viewer";

const SITE_FOLDER = createInMemorySiteFolder({
  "config.json": JSON.stringify({ displayName: "School", redirects: { "/old-team": "/team", "/lesson": "https://app.example.org/lesson" } }),
  "header.html":
    '<header><a href="/">Home</a> <a href="/team">Team</a> <a href="/old-team">Old team</a> <a href="/lesson">Lesson</a> ' +
    '<a href="/downloads/term dates.pdf">Term dates</a> <a href="https://example.org/">Partner</a> <a href="#top">Top</a> <a href="/missing">Missing</a></header>',
  "pages/index.html": "<title>Home</title><h1>Welcome</h1>",
  "pages/team.html": '<title>Team</title><h1>Our team</h1><img src="/images/our team.png" alt="">',
  "pages/news_article_template.html": '<title>{{title}}</title><article><h1>{{title}}</h1><div data-slot="news-body"></div></article>',
  "pages/news/spring-open-day.md": '---\ntitle: Spring open day\ndate: "2026-09-01"\nat_site_root: true\n---\n\nCome and visit.',
  "images/our team.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  "downloads/term dates.pdf": new TextEncoder().encode("%PDF-1.7"),
});

/** What a page's navigation script posts to the viewer when a link is clicked (see preview-navigation-script.ts). */
const LINK_MESSAGE_TYPE = "lesswordpress-preview-link";

interface OfflineSitePages {
  pagesByAddress: Record<string, { documentHtml: string; links: Record<string, { page: string } | { open: string }> }>;
  notFoundDocumentHtml: string;
}

async function drawSchoolViewer() {
  const viewerFiles = await drawOfflineSiteViewer(SITE_FOLDER, "school", undefined);
  const viewerFileText = (path: string) => String(viewerFiles.find((viewerFile) => viewerFile.path === path)?.content);
  const offlineSitePages = JSON.parse(viewerFileText("data.js").replace(/^window\.lesswordpressOfflineSitePages = /, "").replace(/;\n$/, "")) as OfflineSitePages;
  return { viewerFiles, viewerFileText, offlineSitePages };
}

function parsedPage(documentHtml: string | undefined) {
  return new DOMParser().parseFromString(documentHtml ?? "", "text/html");
}

afterEach(() => {
  vi.restoreAllMocks();
  location.hash = "";
});

describe("drawing the download's offline viewer", () => {
  it("draws every page of the site, with the stylesheets beside the viewer and only those", async () => {
    const { viewerFiles, offlineSitePages } = await drawSchoolViewer();
    expect(viewerFiles.map(({ path }) => path)).toEqual([
      "index.html",
      "viewer.js",
      "data.js",
      "shared-assets/news.css",
      "shared-assets/styles.base.css",
      "shared-assets/tailwind-base.css",
    ]);
    expect(viewerFiles.at(-1)!.content).toBe(SHARED_SITE_ASSET_FILES["shared-assets/tailwind-base.css"]);
    // The article template is a page file, so the published site has it at an address too.
    expect(Object.keys(offlineSitePages.pagesByAddress).sort()).toEqual(["/", "/news_article_template", "/spring-open-day", "/team"]);
    expect(parsedPage(offlineSitePages.pagesByAddress["/team"]?.documentHtml).querySelector("h1")!.textContent).toBe("Our team");
    expect(offlineSitePages.notFoundDocumentHtml).toContain("This page could not be found.");
  });

  it("loads the site's files from the site folder beside the viewer, and puts the shared scripts, which are modules, in the page", async () => {
    const { offlineSitePages } = await drawSchoolViewer();
    const teamPage = parsedPage(offlineSitePages.pagesByAddress["/team"]?.documentHtml);
    expect(teamPage.querySelector("img")!.getAttribute("src")).toBe("../school/images/our%20team.png");
    expect([...teamPage.querySelectorAll("link[rel=stylesheet]")].map((stylesheet) => stylesheet.getAttribute("href"))).toEqual([
      "shared-assets/tailwind-base.css",
      "shared-assets/styles.base.css",
      "shared-assets/news.css",
    ]);
    const moduleScripts = [...teamPage.querySelectorAll("script[type=module]")];
    expect(moduleScripts.length).toBeGreaterThan(0);
    expect(moduleScripts.every((moduleScript) => moduleScript.getAttribute("src")!.startsWith("data:text/javascript"))).toBe(true);
    expect(teamPage.head.firstElementChild!.textContent).toContain("postMessage");
  });

  it("works out where each link leads as the preview follows it: forwards, redirects, files and other sites", async () => {
    const { offlineSitePages } = await drawSchoolViewer();
    expect(offlineSitePages.pagesByAddress["/"]!.links).toEqual({
      "/": { page: "/" },
      "/team": { page: "/team" },
      "/old-team": { page: "/team" },
      "/lesson": { open: "https://app.example.org/lesson" },
      "/downloads/term dates.pdf": { open: "../school/downloads/term%20dates.pdf" },
      "https://example.org/": { open: "https://example.org/" },
      "/missing": { page: "/missing" },
    });
  });
});

describe("the offline viewer", () => {
  it("shows the page the address's hash names, and follows the links its page sends", async () => {
    const { viewerFileText, offlineSitePages } = await drawSchoolViewer();
    const windowOpen = vi.spyOn(window, "open").mockImplementation(() => null);
    document.body.innerHTML = '<iframe title="Site preview"></iframe>';
    const pageFrame = document.querySelector("iframe")!;
    // The viewer runs data.js, then viewer.js, from index.html.
    new Function(viewerFileText("data.js"))();
    new Function(viewerFileText("viewer.js"))();
    expect(pageFrame.srcdoc).toBe(offlineSitePages.pagesByAddress["/"]!.documentHtml);

    const sendLink = (href: string, source: MessageEventSource | null = pageFrame.contentWindow) =>
      window.dispatchEvent(new MessageEvent("message", { data: { type: LINK_MESSAGE_TYPE, href }, source }));
    sendLink("/old-team");
    await vi.waitFor(() => expect(pageFrame.srcdoc).toBe(offlineSitePages.pagesByAddress["/team"]!.documentHtml));
    expect(location.hash).toBe("#team");

    sendLink("/downloads/term dates.pdf");
    sendLink("/lesson");
    expect(windowOpen.mock.calls).toEqual([
      ["../school/downloads/term%20dates.pdf", "_blank", "noopener"],
      ["https://app.example.org/lesson", "_blank", "noopener"],
    ]);

    sendLink("/missing");
    await vi.waitFor(() => expect(pageFrame.srcdoc).toBe(offlineSitePages.notFoundDocumentHtml));
    sendLink("/", window);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(location.hash).toBe("#missing");
  });
});
