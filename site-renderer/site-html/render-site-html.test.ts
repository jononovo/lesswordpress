/**
 * Site HTML is drawn as written, without comments, except for the
 * renderer's markers and the few attributes hosted LessWordPress reads its
 * own way.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { openSiteToRender } from "../site-config";
import { renderSiteHtml } from "./render-site-html";

async function drawn(html: string): Promise<string> {
  const site = await openSiteToRender(createInMemorySiteFolder({ "config.json": JSON.stringify({ id: "codejika" }) }));
  return renderSiteHtml(site, html, "index");
}

describe("site HTML", () => {
  it("drops comments and writes text with the same meaning", async () => {
    expect(await drawn("<p>Fish &amp; chips &lt;3&nbsp;<!-- note --></p>")).toBe("<p>Fish &amp; chips &lt;3\u00a0</p>");
  });

  it("keeps scripts and stylesheets as written", async () => {
    expect(await drawn("<script>if (a && b < c) go();</script><style>a > b { color: red }</style>")).toBe(
      "<script>if (a && b < c) go();</script><style>a > b { color: red }</style>",
    );
  });

  it("shows preformatted markup as text, as hosted does", async () => {
    expect(await drawn("<pre><b>bold</b></pre>")).toBe("<pre>&lt;b&gt;bold&lt;/b&gt;</pre>");
  });

  it("turns checked, selected and disabled on only for empty, their own name or true", async () => {
    expect(await drawn('<input checked><input disabled="false"><option selected="selected">A</option>')).toBe(
      '<input checked=""><input><option selected="">A</option>',
    );
  });

  it("swaps a module marker for the module, and shows a warning for an unknown one", async () => {
    expect(await drawn('<div data-module="news-list" data-heading="Latest"></div>')).toBe(
      '<section class="site-news-cards-wrap"><h3 class="site-news-cards-heading">Latest</h3></section>',
    );
    expect(await drawn('<div data-module="weather"></div>')).toBe(
      '<div class="site-module-missing" data-module="weather" role="alert">Unknown module: <code>weather</code></div>',
    );
  });
});
