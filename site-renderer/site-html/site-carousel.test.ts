/**
 * Carousel: an element marked `data-carousel` keeps its slides and gets
 * the previous / next arrows around it.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { openSiteToRender } from "../site-config";
import { renderSitePage } from "./render-site-page";

async function renderedHome(pageHtml: string): Promise<string | undefined> {
  const site = await openSiteToRender(createInMemorySiteFolder({ "pages/index.html": pageHtml }));
  return (await renderSitePage(site, "index"))?.html;
}

describe("carousel", () => {
  it("wraps the slides element with the two arrows", async () => {
    const markup = await renderedHome(
      '<section><div class="quotes" data-carousel><figure>One</figure><figure>Two</figure></div></section>',
    );
    expect(markup).toMatch(
      /^<section><div class="site-carousel"><button type="button" class="site-carousel-previous" aria-label="Previous slide">.*<\/button>/,
    );
    expect(markup).toContain('<div class="quotes" data-carousel=""><figure>One</figure><figure>Two</figure></div>');
    expect(markup).toMatch(
      /<button type="button" class="site-carousel-next" aria-label="Next slide">.*<\/button><\/div><\/section>$/,
    );
  });

  it("leaves an element without the mark alone", async () => {
    expect(await renderedHome('<div class="quotes"><figure>One</figure></div>')).toBe(
      '<div class="quotes"><figure>One</figure></div>',
    );
  });
});
