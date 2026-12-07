/**
 * A site's redirect list (`redirects` in config.json) sends old addresses
 * on, to a site address or a full URL. Published, it becomes Cloudflare's
 * `_redirects` file.
 */
import { describe, expect, it } from "vitest";
import { cloudflareRedirectsFile, findRedirectTarget, siteRedirectListRedirects } from "./site-redirects";

const APP_URL = "https://app.codejika.org/student/code-panel?lessonId=5mw";
const REDIRECTS = {
  "/5min": APP_URL,
  "/learn/P1Training1/": "/news/project-1",
  "/bad-target": "javascript:alert(1)",
  "/other-host": "//example.com/page",
};

describe("site redirects", () => {
  it("match an address with or without a trailing slash", () => {
    expect(findRedirectTarget(REDIRECTS, "/5min")).toBe(APP_URL);
    expect(findRedirectTarget(REDIRECTS, "/5min/")).toBe(APP_URL);
    expect(findRedirectTarget(REDIRECTS, "/learn/P1Training1")).toBe("/news/project-1");
  });

  it("ignore addresses that aren't listed, and targets that aren't addresses or http(s) URLs", () => {
    expect(findRedirectTarget(REDIRECTS, "/schools")).toBeNull();
    expect(findRedirectTarget(REDIRECTS, "/bad-target")).toBeNull();
    expect(findRedirectTarget(REDIRECTS, "/other-host")).toBeNull();
    expect(findRedirectTarget(undefined, "/5min")).toBeNull();
  });

  it("send visitors on permanently, with or without a trailing slash", async () => {
    const redirects = await siteRedirectListRedirects(REDIRECTS, async () => true);
    expect(cloudflareRedirectsFile(redirects)).toBe(
      `/5min ${APP_URL} 308\n` +
        `/5min/ ${APP_URL} 308\n` +
        "/learn/P1Training1 /news/project-1 308\n" +
        "/learn/P1Training1/ /news/project-1 308\n",
    );
  });

  it("write a space in an address so the line keeps its three parts", () => {
    expect(cloudflareRedirectsFile([{ from: "/old page", to: "/new page", status: 308 }])).toBe(
      "/old%20page /new%20page 308\n/old%20page/ /new%20page 308\n",
    );
  });

  it("leave out an address the site has content at, and take the first entry for an address", async () => {
    const redirects = await siteRedirectListRedirects(
      { "/schools": "/elsewhere", "/old": "/first", "/old/": "/second" },
      async (address) => address !== "/schools",
    );
    expect(redirects).toEqual([{ from: "/old", to: "/first", status: 308 }]);
  });
});
