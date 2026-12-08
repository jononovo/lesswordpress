import { describe, expect, it } from "vitest";
import { previewAddressForFile, previewLinkTarget } from "./preview-addresses";

describe("the address the preview opens for a file", () => {
  it("opens a page at its own address, as hosted's previewRouteFor does", () => {
    expect(previewAddressForFile("pages/index.html")).toBe("/");
    expect(previewAddressForFile("pages/team.html")).toBe("/team");
    expect(previewAddressForFile("pages/guide/index.md")).toBe("/guide");
    expect(previewAddressForFile("pages/guide/install.md")).toBe("/guide/install");
    expect(previewAddressForFile("pages/news.html")).toBe("/news");
  });

  it("opens a news article at /news/<slug>, and the home page for files that aren't pages", () => {
    expect(previewAddressForFile("pages/news/welcome.md")).toBe("/news/welcome");
    expect(previewAddressForFile("styles.css")).toBe("/");
    expect(previewAddressForFile("config.json")).toBe("/");
    expect(previewAddressForFile("images/logo.png")).toBe("/");
  });
});

describe("where a link clicked in the preview leads", () => {
  it("draws the site's other addresses, resolved against the page's address", () => {
    expect(previewLinkTarget("/contact", "/")).toEqual({ kind: "site-page", address: "/contact" });
    expect(previewLinkTarget("contact", "/news/welcome")).toEqual({ kind: "site-page", address: "/news/contact" });
    expect(previewLinkTarget("/team?from=home#people", "/")).toEqual({ kind: "site-page", address: "/team" });
  });

  it("opens the site's own files, and other sites, in a new tab", () => {
    expect(previewLinkTarget("/downloads/annual%20report.pdf", "/about")).toEqual({ kind: "site-file", filePath: "downloads/annual report.pdf" });
    expect(previewLinkTarget("/images/logo.png", "/")).toEqual({ kind: "site-file", filePath: "images/logo.png" });
    expect(previewLinkTarget("https://example.org/page", "/")).toEqual({ kind: "elsewhere", url: "https://example.org/page" });
    expect(previewLinkTarget("//example.org/page", "/")).toEqual({ kind: "elsewhere", url: "https://example.org/page" });
    expect(previewLinkTarget("mailto:office@example.org", "/")).toEqual({ kind: "elsewhere", url: "mailto:office@example.org" });
  });

  it("follows no script or data link", () => {
    expect(previewLinkTarget("javascript:alert(1)", "/")).toBeNull();
    expect(previewLinkTarget("data:text/html,<h1>hi</h1>", "/")).toBeNull();
  });
});
