/**
 * Site markdown (article bodies and markdown pages) is drawn as hosted
 * LessWordPress draws it: images as captioned figures sized by title hints,
 * blockquotes as call-outs, raw HTML as text, unsafe addresses emptied.
 */
import { describe, expect, it } from "vitest";
import { renderSiteMarkdown } from "./render-site-markdown";

const inArticleBody = (html: string) => `<div class="news-article-body prose prose-neutral max-w-none">${html}</div>`;

describe("site markdown", () => {
  it("draws an image as a figure, sized and aligned by its title's hints and captioned by its alt", () => {
    expect(renderSiteMarkdown('![Team](/images/team.jpg "size=small align=left")')).toBe(
      inArticleBody(
        '<p><figure class="news-image clear-both float-left mr-4 mb-2 max-w-xs">' +
          '<img src="/images/team.jpg" alt="Team" class="block h-auto w-full rounded">' +
          '<figcaption class="news-image-caption mt-1 text-center text-sm text-neutral-600">Team</figcaption>' +
          "</figure></p>",
      ),
    );
    expect(renderSiteMarkdown("![](/images/plain.jpg)")).toContain(
      '<figure class="news-image clear-both mx-auto my-4 max-w-md"><img src="/images/plain.jpg" alt="" class="block h-auto w-full rounded"></figure>',
    );
  });

  it("draws a blockquote as a call-out", () => {
    expect(renderSiteMarkdown("> Note **this**")).toBe(
      inArticleBody(
        '<blockquote class="news-callout my-4 border-l-4 border-neutral-300 bg-neutral-50 px-4 py-2 italic">\n' +
          "<p>Note <strong>this</strong></p>\n</blockquote>",
      ),
    );
  });

  it("shows raw HTML as text and empties unsafe addresses", () => {
    expect(renderSiteMarkdown("Hi <b>there</b>")).toBe(inArticleBody("<p>Hi &#x3C;b>there&#x3C;/b></p>"));
    expect(renderSiteMarkdown("[x](javascript:alert(1)) [y](/about)")).toBe(
      inArticleBody('<p><a href="">x</a> <a href="/about">y</a></p>'),
    );
  });

  it("draws GitHub tables, aligning cells with a style", () => {
    expect(renderSiteMarkdown("| a | b |\n|:-|-:|\n| 1 | 2 |")).toBe(
      inArticleBody(
        '<table><thead><tr><th style="text-align:left">a</th><th style="text-align:right">b</th></tr></thead>' +
          '<tbody><tr><td style="text-align:left">1</td><td style="text-align:right">2</td></tr></tbody></table>',
      ),
    );
  });
});
