import { articleAddress } from "./news/article-address";
import { getNewsArticle, getSiteRootArticle, type Article } from "./news/news-articles";
import { renderArticlePage } from "./news/render-article-page";
import {
  siteDefaultDescription,
  siteDefaultTitle,
  titleInSiteTemplate,
  type PageHeadMetadata,
} from "./page-document/page-head-metadata";
import { renderSitePageDocument } from "./page-document/site-page-document";
import { resolvePagePath } from "./page-path";
import { siteDisplayName, type SiteToRender } from "./site-config";
import { renderSitePage } from "./site-html/render-site-page";

/** What a site has at an address. */
export type RenderedSiteAddress =
  | { kind: "page"; documentHtml: string }
  /** `/news/<slug>` of an article at the site root, which forwards to `/<slug>` (307). */
  | { kind: "article-forward"; location: string }
  /** Nothing. `redirectListApplies` when the site's redirect list may send the visitor on from here. */
  | { kind: "nothing"; redirectListApplies: boolean };

/**
 * The site at an address, by hosted LessWordPress's three routes:
 *
 * - `/`: the home page, `pages/index.html` (or `pages/index.md`);
 * - `/news`: the news index, `pages/news.html`; `/news/<slug>`: an article,
 *   or a forward to `/<slug>` for an article at the site root;
 * - anything else: a page (`pages/<path>.html`, `pages/<path>/index.html`
 *   or `pages/<path>.md`), else an article at the site root with that slug.
 *
 * Titles follow hosted's metadata: a page's own title in the site's title
 * template (the home page's as it is), articles and the news index
 * suffixed with the site's display name, else the site's defaults.
 */
export async function renderSiteAddress(site: SiteToRender, address: string): Promise<RenderedSiteAddress> {
  const segments = address.split("/").filter(Boolean);
  if (segments.length === 0) return renderHomeAddress(site);
  if (segments[0] === "news") {
    return segments.length === 1 ? renderNewsIndexAddress(site) : renderNewsArticleAddress(site, segments.slice(1));
  }
  return renderPageOrSiteRootArticleAddress(site, segments);
}

async function renderHomeAddress(site: SiteToRender): Promise<RenderedSiteAddress> {
  const page = await renderSitePage(site, "index");
  if (!page) return { kind: "nothing", redirectListApplies: false };
  return renderedPage(site, page.html, {
    title: page.title ?? siteDefaultTitle(site),
    description: page.description ?? siteDefaultDescription(site),
    noindex: false,
  });
}

async function renderNewsIndexAddress(site: SiteToRender): Promise<RenderedSiteAddress> {
  const page = await renderSitePage(site, "news");
  if (!page) return { kind: "nothing", redirectListApplies: false };
  return renderedPage(site, page.html, {
    title: titleInSiteTemplate(site, `News · ${siteDisplayName(site)}`),
    description: siteDefaultDescription(site),
    noindex: false,
  });
}

/** `/news/<slug>`; anything longer is no article. */
async function renderNewsArticleAddress(site: SiteToRender, slugSegments: string[]): Promise<RenderedSiteAddress> {
  const article = slugSegments.length === 1 ? await getNewsArticle(site, slugSegments[0]!) : null;
  if (!article) return { kind: "nothing", redirectListApplies: true };
  if (article.atSiteRoot) return { kind: "article-forward", location: articleAddress(article) };
  const html = await renderArticlePage(site, article);
  if (!html) return { kind: "nothing", redirectListApplies: false };
  return renderedPage(site, html, articleMetadata(site, article));
}

async function renderPageOrSiteRootArticleAddress(site: SiteToRender, segments: string[]): Promise<RenderedSiteAddress> {
  const pagePath = resolvePagePath(segments.join("/"));
  if (pagePath) {
    const page = await renderSitePage(site, pagePath);
    if (page) {
      return renderedPage(site, page.html, {
        title: page.title ? titleInSiteTemplate(site, page.title) : siteDefaultTitle(site),
        description: page.description ?? siteDefaultDescription(site),
        noindex: false,
      });
    }
    const article = await getSiteRootArticle(site, segments);
    const html = article ? await renderArticlePage(site, article) : null;
    if (article && html) return renderedPage(site, html, articleMetadata(site, article));
  }
  return { kind: "nothing", redirectListApplies: true };
}

function articleMetadata(site: SiteToRender, article: Article): PageHeadMetadata {
  return {
    title: titleInSiteTemplate(site, `${article.title} · ${siteDisplayName(site)}`),
    description: article.description ?? siteDefaultDescription(site),
    noindex: false,
  };
}

async function renderedPage(site: SiteToRender, pageHtml: string, metadata: PageHeadMetadata): Promise<RenderedSiteAddress> {
  return { kind: "page", documentHtml: await renderSitePageDocument(site, metadata, pageHtml) };
}
