/** A file as an editor lists it: its path in the folder, and its size for the tree. */
export interface EditorFile {
  path: string;
  size: number;
}

export type FileTreeNode =
  | { kind: "folder"; name: string; path: string; children: FileTreeNode[] }
  | { kind: "file"; name: string; path: string; size: number };

/**
 * The files as hosted's file tree shows them: folders before files at
 * every level, each in name order. A folder's path is the start of every
 * path in it (`pages/news`), which keys whether it's open.
 */
export function buildFileTree(files: readonly EditorFile[]): FileTreeNode[] {
  const topLevelNodes: FileTreeNode[] = [];
  for (const file of files) {
    const pathParts = file.path.split("/").filter(Boolean);
    let siblingNodes = topLevelNodes;
    for (const [partIndex, pathPart] of pathParts.entries()) {
      let node = siblingNodes.find((siblingNode) => siblingNode.name === pathPart);
      if (!node) {
        const nodePath = pathParts.slice(0, partIndex + 1).join("/");
        node =
          partIndex === pathParts.length - 1
            ? { kind: "file", name: pathPart, path: nodePath, size: file.size }
            : { kind: "folder", name: pathPart, path: nodePath, children: [] };
        siblingNodes.push(node);
      }
      if (node.kind !== "folder") break;
      siblingNodes = node.children;
    }
  }
  sortFileTreeNodes(topLevelNodes);
  return topLevelNodes;
}

function sortFileTreeNodes(nodes: FileTreeNode[]): void {
  nodes.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "folder" ? -1 : 1));
  for (const node of nodes) if (node.kind === "folder") sortFileTreeNodes(node.children);
}

/** The folder a file is in, `""` at the top: `pages/news/hello.md` → `pages/news`. */
export function folderPathOf(filePath: string): string {
  return filePath.split("/").slice(0, -1).join("/");
}

/** A file's name without its folder: `pages/news/hello.md` → `hello.md`. */
export function fileNameOf(filePath: string): string {
  return filePath.slice(filePath.lastIndexOf("/") + 1);
}

/** Every folder a file is in, outermost first, which the tree opens to show it: `pages/news/hello.md` → `pages`, `pages/news`. */
export function folderPathsOf(filePath: string): string[] {
  const pathParts = filePath.split("/").filter(Boolean);
  return pathParts.slice(0, -1).map((_, partIndex) => pathParts.slice(0, partIndex + 1).join("/"));
}

/** Where "Move to parent folder" puts a file: `pages/news/index.html` → `pages/index.html`; null for a file at the top. */
export function parentFolderMovePath(filePath: string): string | null {
  const pathParts = filePath.split("/");
  if (pathParts.length < 2) return null;
  const grandparentFolderPath = pathParts.slice(0, -2).join("/");
  const fileName = pathParts[pathParts.length - 1]!;
  return grandparentFolderPath ? `${grandparentFolderPath}/${fileName}` : fileName;
}

/** The folder "Move to parent folder" names: `pages` for `pages/news/index.html`, `(root)` for the top. */
export function parentFolderLabel(filePath: string): string {
  return filePath.split("/").slice(0, -2).join("/") || "(root)";
}

/** The folders "Move to sub-folder" offers: the folders inside the file's own folder. */
export function subfolderMoveOptions(filePath: string, files: readonly EditorFile[]): string[] {
  const folderPath = folderPathOf(filePath);
  const folderPrefix = folderPath ? `${folderPath}/` : "";
  const subfolderPaths = new Set<string>();
  for (const file of files) {
    if (!file.path.startsWith(folderPrefix)) continue;
    const pathInFolder = file.path.slice(folderPrefix.length);
    const slashIndex = pathInFolder.indexOf("/");
    if (slashIndex !== -1) subfolderPaths.add(folderPrefix + pathInFolder.slice(0, slashIndex));
  }
  return [...subfolderPaths].sort();
}
