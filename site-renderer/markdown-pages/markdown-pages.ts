import { readFrontMatter, type MarkdownFileParts } from "../markdown/read-front-matter";
import { NEWS_ARTICLES_FOLDER } from "../news/news-articles";
import { resolvePagePath } from "../page-path";
import type { SiteToRender } from "../site-config";

/**
 * Markdown pages: `pages/<path>.md` is a page at `/<path>`, and a folder's
 * `index.md` is the folder's own page (`pages/guide/index.md` at `/guide`,
 * `pages/index.md` at `/`). An HTML page with the same address wins, and
 * `pages/news/` stays the news articles' folder.
 *
 * Front matter (all optional): `title` (else the first `# ` heading, else
 * the file name), `description`, `order` (place in the docs menu) and
 * `page_template` (else the site's `markdownPages.pageTemplate`).
 */
const PAGES_FOLDER = "pages";
const MARKDOWN_EXTENSION = ".md";
const FOLDER_PAGE_NAME = "index";

export interface MarkdownPage {
  /** The page's path as pages are named: `guide/install`, `guide` for a folder's index, `index` for the home page. */
  pagePath: string;
  title: string;
  description: string | null;
  /** Place among its neighbours in the docs menu; pages without one come after, by title. */
  order: number | null;
  /** Page template named in the page's own front matter. */
  pageTemplate: string | null;
  /** True for a folder's own page (`<folder>/index.md`). */
  isFolderPage: boolean;
  /** The markdown after the front matter. */
  body: string;
}

/** The markdown page at `pagePath`, or null when there is none. */
export async function loadMarkdownPage(site: SiteToRender, pagePath: string): Promise<MarkdownPage | null> {
  for (const file of markdownFilesFor(pagePath)) {
    const raw = await site.folder.readTextFile(file);
    if (raw !== null) return parseMarkdownPage(pagePath, file, raw);
  }
  return null;
}

/**
 * Every markdown page of the site, for the docs menu. Files whose address
 * a visitor couldn't type (spaces, dots) and files that don't parse are
 * left out.
 */
export async function listMarkdownPages(site: SiteToRender): Promise<MarkdownPage[]> {
  const files = (await site.folder.listFilePaths(PAGES_FOLDER)).sort((a, b) => a.localeCompare(b));
  const pages: MarkdownPage[] = [];
  for (const file of files) {
    if (!file.endsWith(MARKDOWN_EXTENSION) || file.startsWith(`${NEWS_ARTICLES_FOLDER}/`)) continue;
    const pagePath = pagePathOf(file.slice(PAGES_FOLDER.length + 1, -MARKDOWN_EXTENSION.length));
    if (resolvePagePath(pagePath) !== pagePath) continue;
    const raw = await site.folder.readTextFile(file);
    if (raw === null) continue;
    const page = parseMarkdownPage(pagePath, file, raw);
    if (page) pages.push(page);
  }
  return pages;
}

/** `guide/index` → `guide`; the home page keeps `index`. */
export function pagePathOf(pathWithoutExtension: string): string {
  return pathWithoutExtension.endsWith(`/${FOLDER_PAGE_NAME}`)
    ? pathWithoutExtension.slice(0, -(FOLDER_PAGE_NAME.length + 1))
    : pathWithoutExtension;
}

/** `getting-started` → `Getting started`. */
export function humanizeName(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
}

/** The markdown files that could be the page at `pagePath`, in the order they're tried. */
function markdownFilesFor(pagePath: string): string[] {
  const files = [`${PAGES_FOLDER}/${pagePath}${MARKDOWN_EXTENSION}`];
  if (pagePath !== FOLDER_PAGE_NAME && !pagePath.endsWith(`/${FOLDER_PAGE_NAME}`)) {
    files.push(`${PAGES_FOLDER}/${pagePath}/${FOLDER_PAGE_NAME}${MARKDOWN_EXTENSION}`);
  }
  return files.filter((file) => !file.startsWith(`${NEWS_ARTICLES_FOLDER}/`));
}

function parseMarkdownPage(pagePath: string, file: string, raw: string): MarkdownPage | null {
  let parts: MarkdownFileParts;
  try {
    parts = readFrontMatter(raw);
  } catch {
    return null;
  }
  const data = parts.frontMatter;
  const fileName = file.slice(file.lastIndexOf("/") + 1, -MARKDOWN_EXTENSION.length);
  const isFolderPage = fileName === FOLDER_PAGE_NAME && pagePath !== FOLDER_PAGE_NAME;
  return {
    pagePath,
    title:
      textField(data.title) ??
      firstHeadingText(parts.body) ??
      humanizeName(isFolderPage ? pagePath.slice(pagePath.lastIndexOf("/") + 1) : fileName),
    description: textField(data.description),
    order: typeof data.order === "number" && Number.isFinite(data.order) ? data.order : null,
    pageTemplate: textField(data.page_template),
    isFolderPage,
    body: parts.body,
  };
}

function textField(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** The text of the first `# ` heading outside code blocks, without inline markdown. */
function firstHeadingText(markdown: string): string | null {
  let inCodeBlock = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) inCodeBlock = !inCodeBlock;
    if (inCodeBlock) continue;
    const match = /^#\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      const text = match[1]!
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/[`*_]/g, "")
        .trim();
      if (text) return text;
    }
  }
  return null;
}
