/**
 * Page templates: a page that names a template is drawn inside
 * `page-templates/<name>.html`, its `slot="…"` elements filling the
 * template's places and the rest filling `page-body`. A page that names
 * none is drawn as written.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { openSiteToRender } from "../site-config";
import { slotNamesIn } from "./page-template";
import { renderSitePage } from "./render-site-page";

const STANDARD_TEMPLATE =
  '<section class="banner">' +
  '<div data-slot="banner-image"><img src="/images/page-header.jpg" alt=""></div>' +
  '<div data-slot="banner-heading"></div>' +
  '<div class="subtitle"><div data-slot="banner-subtitle"></div></div>' +
  "</section>" +
  '<div data-slot="page-body"></div>';

function page(head: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head>${head}</head><body>${body}</body></html>`;
}

async function renderedPage(files: Record<string, string>, pagePath: string) {
  const site = await openSiteToRender(
    createInMemorySiteFolder({ "page-templates/standard.html": STANDARD_TEMPLATE, ...files }),
  );
  return renderSitePage(site, pagePath);
}

describe("page templates", () => {
  it("draws a page that names no template as written", async () => {
    const result = await renderedPage(
      { "pages/curriculum.html": page("<title>Curriculum</title>", '<section class="prose"><h1>Curriculum</h1></section>') },
      "curriculum",
    );
    expect(result?.html).toBe('<section class="prose"><h1>Curriculum</h1></section>');
  });

  it("places the page's slot elements in the template and the rest in the page body", async () => {
    const result = await renderedPage(
      {
        "pages/schools.html": page(
          '<title>Schools</title><meta name="description" content="For schools."><meta name="page-template" content="standard">',
          '<h1 slot="banner-heading">Schools</h1>' +
            '<p slot="banner-subtitle">Line one</p><p slot="banner-subtitle">Line two</p>' +
            '<div class="cards">Cards</div>',
        ),
      },
      "schools",
    );
    expect(result?.html).toBe(
      '<section class="banner"><img src="/images/page-header.jpg" alt=""><h1>Schools</h1>' +
        '<div class="subtitle"><p>Line one</p><p>Line two</p></div></section>' +
        '<div class="cards">Cards</div>',
    );
    expect(result).toMatchObject({ title: "Schools", description: "For schools." });
  });

  it("a page's own slot element replaces the template's default content", async () => {
    const result = await renderedPage(
      {
        "pages/mandela22.html": page(
          '<meta name="page-template" content="standard">',
          '<img slot="banner-image" src="/images/mandela.jpg" alt=""><h1 slot="banner-heading">Mandela Day</h1>',
        ),
      },
      "mandela22",
    );
    expect(result?.html).toContain('<img src="/images/mandela.jpg" alt=""><h1>Mandela Day</h1>');
    expect(result?.html).not.toContain("page-header.jpg");
  });

  it("keeps an element whose slot the template doesn't have in the page body", async () => {
    const result = await renderedPage(
      {
        "pages/business.html": page(
          '<meta name="page-template" content="standard">',
          '<h1 slot="banner-heading">Business</h1><p slot="banner-sidebar">Kept</p>',
        ),
      },
      "business",
    );
    expect(result?.html).toMatch(/<\/section><p slot="banner-sidebar">Kept<\/p>$/);
  });

  it("a page that names a missing template, or one without a page body, is not found", async () => {
    expect(
      await renderedPage(
        { "pages/missing.html": page('<meta name="page-template" content="wide">', "<p>Hi</p>") },
        "missing",
      ),
    ).toBeNull();
    expect(
      await renderedPage(
        {
          "page-templates/no-body.html": '<section class="banner"></section>',
          "pages/no-body.html": page('<meta name="page-template" content="no-body">', "<p>Hi</p>"),
        },
        "no-body",
      ),
    ).toBeNull();
  });

  it("finds the slot markers a template has", () => {
    expect(slotNamesIn(STANDARD_TEMPLATE)).toEqual(
      new Set(["banner-image", "banner-heading", "banner-subtitle", "page-body"]),
    );
  });
});
