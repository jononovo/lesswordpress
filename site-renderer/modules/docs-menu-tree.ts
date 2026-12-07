import { humanizeName, type MarkdownPage } from "../markdown-pages/markdown-pages";

/**
 * The docs menu's tree, built from a site's markdown pages: each folder is
 * an entry that opens into its pages and subfolders. A folder's own page
 * (`<folder>/index.md`) gives the folder its title, order and link;
 * without one the folder is titled from its name. Entries sort by `order`,
 * then title; entries without an order come after. The home page
 * (`pages/index.md`) comes first.
 */
export interface DocsMenuPage {
  kind: "page";
  pagePath: string;
  title: string;
  order: number | null;
}

export interface DocsMenuFolder {
  kind: "folder";
  folderPath: string;
  title: string;
  order: number | null;
  /** The folder's own page, when it has an `index.md`. */
  pagePath: string | null;
  entries: DocsMenuEntry[];
}

export type DocsMenuEntry = DocsMenuPage | DocsMenuFolder;

const HOME_PAGE_PATH = "index";

/**
 * The menu entries for the site's markdown pages. With `rootFolder`, only
 * that folder's pages and subfolders, its own page first.
 */
export function buildDocsMenuTree(pages: MarkdownPage[], rootFolder?: string): DocsMenuEntry[] {
  const root: DocsMenuFolder = { kind: "folder", folderPath: "", title: "", order: null, pagePath: null, entries: [] };
  const folders = new Map<string, DocsMenuFolder>([["", root]]);

  const folderAt = (folderPath: string): DocsMenuFolder => {
    const existing = folders.get(folderPath);
    if (existing) return existing;
    const slash = folderPath.lastIndexOf("/");
    const folder: DocsMenuFolder = {
      kind: "folder",
      folderPath,
      title: humanizeName(folderPath.slice(slash + 1)),
      order: null,
      pagePath: null,
      entries: [],
    };
    folders.set(folderPath, folder);
    folderAt(slash === -1 ? "" : folderPath.slice(0, slash)).entries.push(folder);
    return folder;
  };

  for (const page of pages) {
    if (page.isFolderPage) {
      const folder = folderAt(page.pagePath);
      folder.title = page.title;
      folder.order = page.order;
      folder.pagePath = page.pagePath;
      continue;
    }
    const slash = page.pagePath.lastIndexOf("/");
    folderAt(slash === -1 ? "" : page.pagePath.slice(0, slash)).entries.push({
      kind: "page",
      pagePath: page.pagePath,
      title: page.title,
      order: page.order,
    });
  }

  for (const folder of folders.values()) folder.entries.sort(compareEntries);

  if (!rootFolder) return root.entries;
  const folder = folders.get(rootFolder);
  if (!folder) return [];
  const ownPage: DocsMenuEntry[] = folder.pagePath
    ? [{ kind: "page", pagePath: folder.pagePath, title: folder.title, order: folder.order }]
    : [];
  return [...ownPage, ...folder.entries];
}

function compareEntries(a: DocsMenuEntry, b: DocsMenuEntry): number {
  const aHome = a.kind === "page" && a.pagePath === HOME_PAGE_PATH;
  const bHome = b.kind === "page" && b.pagePath === HOME_PAGE_PATH;
  if (aHome !== bHome) return aHome ? -1 : 1;
  if (a.order !== b.order) {
    if (a.order === null) return 1;
    if (b.order === null) return -1;
    return a.order - b.order;
  }
  return a.title.localeCompare(b.title);
}

/** Whether the page at `pagePath` is the folder's own page or inside it. */
export function folderHoldsPage(folder: DocsMenuFolder, pagePath: string): boolean {
  return folder.pagePath === pagePath || pagePath.startsWith(`${folder.folderPath}/`);
}
