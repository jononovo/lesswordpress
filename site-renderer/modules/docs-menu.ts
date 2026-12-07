import { escapeHtml } from "../html-writing";
import { listMarkdownPages } from "../markdown-pages/markdown-pages";
import { buildDocsMenuTree, folderHoldsPage, type DocsMenuEntry } from "./docs-menu-tree";
import type { SiteModule } from "./site-module";

/**
 * The left-hand menu of a documentation site, built from the site's
 * markdown pages (`pages/**\/*.md`, news aside):
 *
 *   <div data-module="docs-menu" data-heading="Guides" data-folder="guides"></div>
 *
 * Each folder is an entry that opens into its pages; the folder holding
 * the page being shown starts open and that page is marked
 * `aria-current="page"`. Class hooks `.site-docs-menu*` are styled in the
 * shared `styles.base.css`.
 */
export const docsMenu: SiteModule = {
  id: "docs-menu",
  async renderHtml(attrs, { site, pagePath }) {
    const entries = buildDocsMenuTree(await listMarkdownPages(site), attrs.folder?.trim() || undefined);
    const heading = attrs.heading?.trim() ?? "";
    return (
      `<nav class="site-docs-menu" aria-label="${escapeHtml(heading || "Documentation")}">` +
      (heading ? `<p class="site-docs-menu-heading">${escapeHtml(heading)}</p>` : "") +
      docsMenuListHtml(entries, pagePath) +
      `</nav>`
    );
  },
};

function docsMenuListHtml(entries: DocsMenuEntry[], currentPagePath: string): string {
  const items = entries.map((entry) => {
    if (entry.kind === "page") return `<li>${docsMenuLinkHtml(entry.pagePath, entry.title, currentPagePath)}</li>`;
    const title = entry.pagePath
      ? docsMenuLinkHtml(entry.pagePath, entry.title, currentPagePath)
      : `<span>${escapeHtml(entry.title)}</span>`;
    return (
      `<li class="site-docs-menu-folder"><details${folderHoldsPage(entry, currentPagePath) ? " open" : ""}>` +
      `<summary class="site-docs-menu-folder-title">${title}</summary>` +
      docsMenuListHtml(entry.entries, currentPagePath) +
      `</details></li>`
    );
  });
  return `<ul class="site-docs-menu-list">${items.join("")}</ul>`;
}

function docsMenuLinkHtml(pagePath: string, title: string, currentPagePath: string): string {
  const address = pagePath === "index" ? "/" : `/${pagePath}`;
  return (
    `<a class="site-docs-menu-link" href="${escapeHtml(address)}"${pagePath === currentPagePath ? ` aria-current="page"` : ""}>` +
    `${escapeHtml(title)}</a>`
  );
}
