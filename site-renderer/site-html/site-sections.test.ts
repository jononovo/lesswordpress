/**
 * Site sections: `<div data-section="<name>">` draws the site's
 * `sections/<name>.html` in place, on pages and inside page templates.
 * A missing section, or a section placing another, shows a warning.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { openSiteToRender } from "../site-config";
import { renderSitePage } from "./render-site-page";

async function renderedMarkup(files: Record<string, string>, pagePath: string): Promise<string | undefined> {
  const site = await openSiteToRender(
    createInMemorySiteFolder({
      "sections/contacts.html": '<section class="contacts"><a href="/schools">Schools</a></section>',
      ...files,
    }),
  );
  return (await renderSitePage(site, pagePath))?.html;
}

describe("site sections", () => {
  it("draws the section where the page places it, with the site's links", async () => {
    expect(
      await renderedMarkup(
        { "pages/mandela22.html": '<h1>Mandela Day</h1><div data-section="contacts"></div><p>End</p>' },
        "mandela22",
      ),
    ).toBe('<h1>Mandela Day</h1><section class="contacts"><a href="/schools">Schools</a></section><p>End</p>');
  });

  it("works inside a page template's page body", async () => {
    expect(
      await renderedMarkup(
        {
          "page-templates/standard.html": '<header>Banner</header><div data-slot="page-body"></div>',
          "pages/schools.html":
            '<html><head><meta name="page-template" content="standard"></head><body><div data-section="contacts"></div></body></html>',
        },
        "schools",
      ),
    ).toBe('<header>Banner</header><section class="contacts"><a href="/schools">Schools</a></section>');
  });

  it("shows a warning for a missing section", async () => {
    expect(await renderedMarkup({ "pages/index.html": '<div data-section="courses"></div>' }, "index")).toBe(
      '<div class="site-section-missing" data-section="courses" role="alert">Unknown section: <code>courses</code></div>',
    );
  });

  it("a section can't place another section", async () => {
    expect(
      await renderedMarkup(
        {
          "sections/outer.html": '<div class="outer"><div data-section="contacts"></div></div>',
          "pages/index.html": '<div data-section="outer"></div>',
        },
        "index",
      ),
    ).toBe(
      '<div class="outer"><div class="site-section-missing" data-section="contacts" role="alert">' +
        "A section can&#39;t place another section: <code>contacts</code></div></div>",
    );
  });
});
