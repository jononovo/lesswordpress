// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true}}
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../../site-renderer/in-memory-site-folder";
import { drawPreviewPage } from "./preview-page-drawing";

const SITE_FOLDER = createInMemorySiteFolder({
  "config.json": JSON.stringify({ displayName: "School", redirects: { "/old-team": "/team", "/lesson": "https://app.example.org/lesson" } }),
  "header.html": '<header><a href="/">Home</a></header>',
  "pages/index.html": "<title>Home</title><h1>Welcome</h1>",
  "pages/team.html": '<title>Team</title><h1>Our team</h1><img src="/images/team.png" alt="">',
  "pages/news/spring-open-day.md": '---\ntitle: Spring open day\ndate: "2026-09-01"\nat_site_root: true\n---\n\nCome and visit.',
  "images/team.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
});

function drawFor(address: string, followRedirectElsewhere = false) {
  return drawPreviewPage(SITE_FOLDER, address, { turnstileSiteKey: undefined, followRedirectElsewhere });
}

describe("drawing a preview page", () => {
  it("draws the site's page with its files in it and the navigation script first in its head", async () => {
    const drawnPage = await drawFor("/team");
    expect(drawnPage).toMatchObject({ kind: "page", address: "/team" });
    const page = new DOMParser().parseFromString(drawnPage.kind === "page" ? drawnPage.documentHtml : "", "text/html");
    expect(page.querySelector("h1")!.textContent).toBe("Our team");
    expect(page.head.firstElementChild!.localName).toBe("script");
    expect(page.querySelector("img")!.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    expect([...page.querySelectorAll("link[href], script[src]")].map((element) => element.getAttribute("href") ?? element.getAttribute("src"))).toEqual(
      expect.arrayContaining([expect.stringMatching(/^data:text\/css;/), expect.stringMatching(/^data:text\/javascript;/)]),
    );
    expect(drawnPage.kind === "page" && drawnPage.documentHtml).not.toContain('"/shared-assets/');
  });

  it("follows an article's forward and the site's redirect list, as the published site does", async () => {
    expect(await drawFor("/news/spring-open-day")).toMatchObject({ kind: "page", address: "/spring-open-day" });
    expect(await drawFor("/old-team")).toMatchObject({ kind: "page", address: "/team" });
  });

  it("leaves for another site only when a clicked link asked for the address", async () => {
    expect(await drawFor("/lesson", true)).toEqual({ kind: "elsewhere", url: "https://app.example.org/lesson" });
    const redrawnPage = await drawFor("/lesson");
    expect(redrawnPage).toMatchObject({ kind: "page", address: "/lesson" });
    expect(redrawnPage.kind === "page" && redrawnPage.documentHtml).toContain("This page could not be found.");
  });

  it("draws the 404 page where the site has nothing", async () => {
    const drawnPage = await drawFor("/missing");
    expect(drawnPage).toMatchObject({ kind: "page", address: "/missing" });
    expect(drawnPage.kind === "page" && drawnPage.documentHtml).toContain("This page could not be found.");
  });
});
