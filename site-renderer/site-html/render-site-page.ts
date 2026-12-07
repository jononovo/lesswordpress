import { loadMarkdownPage } from "../markdown-pages/markdown-pages";
import { renderSiteMarkdown } from "../markdown/render-site-markdown";
import type { SiteToRender } from "../site-config";
import { PAGE_BODY_SLOT, groupPageNodesBySlot, pageTemplateName, slotNamesIn } from "./page-template";
import { parseSiteHtml, renderSiteHtml, renderSiteNodes } from "./render-site-html";
import { PAGE_TEMPLATES_FOLDER, readSiteHtmlPart } from "./site-html-parts";

/** A site page drawn as plain HTML, with the title and description it names. */
export interface RenderedSitePage {
  html: string;
  title: string | null;
  description: string | null;
}

/**
 * A site page: `pages/<path>.html` (or `pages/<path>/index.html`), drawn as
 * written or inside the page template it names (`page-template.ts`), else
 * the markdown page `pages/<path>.md` (see `renderMarkdownPage`). Null when
 * there is no such page, or it names a template the site doesn't have or
 * one without a `page-body` place.
 */
export async function renderSitePage(site: SiteToRender, pagePath: string): Promise<RenderedSitePage | null> {
  const raw = await loadPageHtml(site, pagePath);
  if (!raw) return renderMarkdownPage(site, pagePath);
  const page = parseSiteHtml(raw);
  const templateName = pageTemplateName(page.root);
  if (!templateName) {
    const html = await renderSiteNodes(page.body.childNodes, { site, pagePath });
    return { html, title: page.title, description: page.description };
  }

  const template = await readPageTemplate(site, templateName);
  if (!template) return null;
  const slots: Record<string, string> = {};
  for (const [slot, nodes] of groupPageNodesBySlot(page.body.childNodes, template.slotNames)) {
    slots[slot] = await renderSiteNodes(nodes, { site, pagePath });
  }
  const html = await renderSiteHtml(site, template.html, pagePath, slots);
  return { html, title: page.title, description: page.description };
}

async function loadPageHtml(site: SiteToRender, pagePath: string): Promise<string | null> {
  const candidates = [`pages/${pagePath}.html`];
  if (!pagePath.endsWith("/index")) candidates.push(`pages/${pagePath}/index.html`);
  for (const candidate of candidates) {
    const html = await site.folder.readTextFile(candidate);
    if (html) return html;
  }
  return null;
}

/**
 * A page template's HTML and the names of its places, or null when the
 * site has no such template or it has no `page-body` place.
 */
async function readPageTemplate(
  site: SiteToRender,
  templateName: string,
): Promise<{ html: string; slotNames: Set<string> } | null> {
  const html = await readSiteHtmlPart(site, PAGE_TEMPLATES_FOLDER, templateName);
  if (!html) return null;
  const slotNames = slotNamesIn(html);
  return slotNames.has(PAGE_BODY_SLOT) ? { html, slotNames } : null;
}

/**
 * A markdown page (`markdown-pages/markdown-pages.ts`), drawn in the page
 * template its front matter names (`page_template`), else in the site's
 * `markdownPages.pageTemplate` from `config.json`, else on its own. The
 * rendered markdown fills the template's `page-body` place. Null like an
 * HTML page when the template is missing or has no `page-body` place.
 */
async function renderMarkdownPage(site: SiteToRender, pagePath: string): Promise<RenderedSitePage | null> {
  const page = await loadMarkdownPage(site, pagePath);
  if (!page) return null;
  const body = renderSiteMarkdown(page.body);
  const templateName = page.pageTemplate ?? site.config?.markdownPages?.pageTemplate ?? null;
  if (!templateName) return { html: body, title: page.title, description: page.description };

  const template = await readPageTemplate(site, templateName);
  if (!template) return null;
  const html = await renderSiteHtml(site, template.html, pagePath, { [PAGE_BODY_SLOT]: body });
  return { html, title: page.title, description: page.description };
}
