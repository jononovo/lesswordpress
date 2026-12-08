// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true}}
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../../site-renderer/in-memory-site-folder";
import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import { inlinePreviewPageFiles } from "./preview-page-files";

const textEncoder = new TextEncoder();
const LOGO = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);
const LOGO_TWICE_AS_BIG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 2]);
const HERO = new Uint8Array([0xff, 0xd8, 0xff, 3]);
const CLIP = new Uint8Array([0, 0, 0, 0x18, 4]);

const SITE_FOLDER = createInMemorySiteFolder({
  "images/logo.png": LOGO,
  "images/logo@2x.png": LOGO_TWICE_AS_BIG,
  "images/my hero.jpg": HERO,
  "downloads/clip.mp4": CLIP,
  "downloads/print.css": textEncoder.encode('@import "extra.css";\n.hero { background: url(../images/my%20hero.jpg); }'),
  "downloads/extra.css": textEncoder.encode("@import url(print.css);\n.extra { color: red; }"),
});

/** A data: URL's type and its content as text. */
function readDataUrl(dataUrl: string | null | undefined): { contentType: string; text: string } {
  const [, contentType = "", base64 = ""] = /^data:([^,]*);base64,(.*)$/s.exec(dataUrl ?? "") ?? [];
  return { contentType, text: new TextDecoder().decode(Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))) };
}

function readDataUrlBytes(dataUrl: string | null | undefined): Uint8Array {
  const base64 = (dataUrl ?? "").slice((dataUrl ?? "").indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

async function inlinedPage(bodyHtml: string, headHtml = "", pageAddress = "/") {
  const page = new DOMParser().parseFromString(`<!DOCTYPE html><html><head>${headHtml}</head><body>${bodyHtml}</body></html>`, "text/html");
  await inlinePreviewPageFiles(page, pageAddress, SITE_FOLDER);
  return page;
}

describe("a preview page carrying its own files", () => {
  it("puts the site's images and downloads in the page, typed by their paths", async () => {
    const page = await inlinedPage(
      '<img id="logo" src="/images/logo.png" srcset="/images/logo.png 1x, /images/logo@2x.png 2x">' +
        '<video poster="/images/my%20hero.jpg"><source src="clip.mp4"></video>' +
        '<a href="/downloads/clip.mp4">Clip</a><img id="missing" src="/images/missing.png">',
      "",
      "/downloads/",
    );
    const logo = page.getElementById("logo")!;
    expect(readDataUrl(logo.getAttribute("src")).contentType).toBe("image/png");
    expect(readDataUrlBytes(logo.getAttribute("src"))).toEqual(LOGO);
    const [logoCandidate, biggerLogoCandidate] = logo.getAttribute("srcset")!.split(", ");
    expect(logoCandidate).toMatch(/^data:image\/png;base64,\S+ 1x$/);
    expect(readDataUrlBytes(biggerLogoCandidate!.replace(/ 2x$/, ""))).toEqual(LOGO_TWICE_AS_BIG);
    expect(readDataUrlBytes(page.querySelector("video")!.getAttribute("poster"))).toEqual(HERO);
    expect(readDataUrl(page.querySelector("source")!.getAttribute("src")).contentType).toBe("video/mp4");
    expect(page.querySelector("a")!.getAttribute("href")).toBe("/downloads/clip.mp4");
    expect(page.getElementById("missing")!.getAttribute("src")).toBe("/images/missing.png");
  });

  it("carries the files that styles use, in style attributes, style elements and stylesheets with their imports", async () => {
    const page = await inlinedPage(
      `<div id="banner" style="background-image: url('/images/my%20hero.jpg')"></div>`,
      '<link rel="stylesheet" href="/downloads/print.css"><style>.logo { background: url("images/logo.png"); }</style>',
    );
    expect(page.getElementById("banner")!.getAttribute("style")).toMatch(/^background-image: url\("data:image\/jpeg;base64,[^"]+"\)$/);
    expect(page.querySelector("style")!.textContent).toMatch(/^\.logo \{ background: url\("data:image\/png;base64,[^"]+"\); \}$/);

    const printStylesheet = readDataUrl(page.querySelector("link")!.getAttribute("href"));
    expect(printStylesheet.contentType).toBe("text/css;charset=utf-8");
    const [, extraStylesheetUrl] = /^@import url\("([^"]+)"\);/.exec(printStylesheet.text) ?? [];
    // print.css imports extra.css, which imports print.css back: that reference stays as it was.
    expect(readDataUrl(extraStylesheetUrl).text).toBe("@import url(print.css);\n.extra { color: red; }");
    const [, heroUrl] = /\.hero \{ background: url\("([^"]+)"\); \}$/.exec(printStylesheet.text) ?? [];
    expect(readDataUrlBytes(heroUrl)).toEqual(HERO);
  });

  it("puts LessWordPress's shared stylesheets and scripts in the page, with the modules a script imports", async () => {
    const page = await inlinedPage(
      "",
      '<link rel="stylesheet" href="/shared-assets/tailwind-base.css">' +
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">' +
        '<script type="module" src="/shared-assets/site-video.js"></script>',
    );
    const [sharedStylesheet, googleFonts] = page.querySelectorAll("link");
    expect(readDataUrl(sharedStylesheet!.getAttribute("href")).contentType).toBe("text/css;charset=utf-8");
    expect(googleFonts!.getAttribute("href")).toBe("https://fonts.googleapis.com/css2?family=Inter");

    const videoScript = readDataUrl(page.querySelector("script")!.getAttribute("src"));
    expect(videoScript.contentType).toBe("text/javascript;charset=utf-8");
    const [, importedModuleUrl] = /from "(data:[^"]+)"/.exec(videoScript.text) ?? [];
    expect(readDataUrl(importedModuleUrl).text).toBe(SHARED_SITE_ASSET_FILES["shared-assets/youtube-video-addresses.js"]);
  });

  it("loads each file from its address outside the page when given one, all but module scripts and their imports", async () => {
    const page = new DOMParser().parseFromString(
      '<!DOCTYPE html><html><head><link rel="stylesheet" href="/shared-assets/news.css"><script type="module" src="/shared-assets/site-video.js"></script>' +
        '<style>.hero { background: url("/images/my%20hero.jpg"); }</style></head>' +
        '<body><img src="/images/logo.png" srcset="/images/logo.png 1x, /images/logo@2x.png 2x"><a href="/downloads/clip.mp4">Clip</a></body></html>',
      "text/html",
    );
    await inlinePreviewPageFiles(page, "/", SITE_FOLDER, ({ kind, filePath }) => `outside/${kind}/${filePath}`);
    expect(page.querySelector("link")!.getAttribute("href")).toBe("outside/shared/shared-assets/news.css");
    expect(page.querySelector("style")!.textContent).toBe('.hero { background: url("outside/public/images/my hero.jpg"); }');
    expect(page.querySelector("img")!.getAttribute("src")).toBe("outside/public/images/logo.png");
    expect(page.querySelector("img")!.getAttribute("srcset")).toBe("outside/public/images/logo.png 1x, outside/public/images/logo@2x.png 2x");
    expect(page.querySelector("a")!.getAttribute("href")).toBe("/downloads/clip.mp4");
    const videoScript = readDataUrl(page.querySelector("script")!.getAttribute("src"));
    const [, importedModuleUrl] = /from "(data:[^"]+)"/.exec(videoScript.text) ?? [];
    expect(readDataUrl(importedModuleUrl).text).toBe(SHARED_SITE_ASSET_FILES["shared-assets/youtube-video-addresses.js"]);
  });
});
