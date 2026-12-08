import { ChevronRight, Folder, FolderOpen } from "lucide-react";
import { useMemo } from "react";
import { mergeClassNames } from "../builder-ui/class-names";
import { formatByteSize } from "../builder-ui/format-byte-size";
import { FileManageMenu } from "./FileManageMenu";
import { buildFileTree, parentFolderMovePath, subfolderMoveOptions, type EditorFile, type FileTreeNode } from "./file-tree";

/** What a file's menu does. A file has one when the member may move and delete it. */
interface FileMenuActions {
  hasFileMenu: (filePath: string) => boolean;
  onRename: (filePath: string) => void;
  onMoveToParentFolder: (filePath: string) => void;
  onMoveToSubfolder: (filePath: string) => void;
  onDelete: (filePath: string) => void;
}

interface FileTreeProps {
  files: readonly EditorFile[];
  activePath: string | null;
  expandedFolders: ReadonlySet<string>;
  /** Files with unsaved edits, which get an amber dot. */
  unsavedPaths: ReadonlySet<string>;
  onToggleFolder: (folderPath: string) => void;
  onSelectFile: (filePath: string) => void;
  /** Without them, as in Master Files, files have no menu. */
  fileMenuActions?: FileMenuActions;
}

/** Hosted's file tree: folders open and close, a file opens on a click or Enter, and each file shows its size or its menu. */
export function FileTree(fileTreeProps: FileTreeProps) {
  const tree = useMemo(() => buildFileTree(fileTreeProps.files), [fileTreeProps.files]);
  return (
    <ul className="flex-1 overflow-y-auto py-2 text-sm">
      {tree.length === 0 && <li className="px-4 py-2 text-neutral-500">No files yet.</li>}
      {tree.map((node) => (
        <FileTreeRow key={node.path} node={node} depth={0} fileTreeProps={fileTreeProps} />
      ))}
    </ul>
  );
}

function FileTreeRow({ node, depth, fileTreeProps }: { node: FileTreeNode; depth: number; fileTreeProps: FileTreeProps }) {
  const { files, activePath, expandedFolders, unsavedPaths, onToggleFolder, onSelectFile, fileMenuActions } = fileTreeProps;
  // Each level indents 12px more than the 16px the tree starts at.
  const indent = { paddingLeft: `${16 + depth * 12}px` };

  if (node.kind === "folder") {
    const folderOpen = expandedFolders.has(node.path);
    return (
      <li>
        <button
          type="button"
          onClick={() => onToggleFolder(node.path)}
          className="flex w-full items-center gap-1.5 py-1.5 pr-3 text-left text-neutral-700 hover:bg-neutral-100"
          style={indent}
          aria-expanded={folderOpen}
        >
          <ChevronRight className={mergeClassNames("h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform", folderOpen && "rotate-90")} />
          {folderOpen ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-neutral-500" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-neutral-500" />}
          <span className="truncate font-mono text-xs">{node.name}</span>
        </button>
        {folderOpen && (
          <ul>
            {node.children.map((childNode) => (
              <FileTreeRow key={childNode.path} node={childNode} depth={depth + 1} fileTreeProps={fileTreeProps} />
            ))}
          </ul>
        )}
      </li>
    );
  }

  const fileOpen = activePath === node.path;
  const hasFileMenu = fileMenuActions?.hasFileMenu(node.path) ?? false;
  // The menu sits inside the row, and buttons can't hold buttons, so the row is a div that acts as one.
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectFile(node.path)}
        onKeyDown={(keyboardEvent) => {
          if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
            keyboardEvent.preventDefault();
            onSelectFile(node.path);
          }
        }}
        data-active={fileOpen ? "true" : undefined}
        className={mergeClassNames(
          "group flex w-full cursor-pointer items-center justify-between gap-2 py-1.5 pr-3 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-neutral-400",
          fileOpen ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100",
        )}
        style={indent}
      >
        {/* The spacer lines file names up with the folder names above them, past the chevron and folder icon. */}
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="inline-block w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate font-mono text-xs">{node.name}</span>
          {unsavedPaths.has(node.path) && (
            <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-label="Unsaved changes" title="Unsaved changes" />
          )}
        </span>
        {/* The size and the menu share one box, so the row doesn't shift when the menu shows. */}
        <span className="relative flex h-7 w-14 shrink-0 items-center justify-end">
          <span
            className={mergeClassNames(
              "absolute inset-0 flex items-center justify-end whitespace-nowrap text-[10px]",
              fileOpen ? "text-neutral-300" : "text-neutral-400",
              hasFileMenu && "group-hover:invisible group-focus-within:invisible group-data-[active=true]:invisible",
            )}
          >
            {formatByteSize(node.size)}
          </span>
          {fileMenuActions && hasFileMenu && (
            <FileManageMenu
              filePath={node.path}
              canMoveToParentFolder={parentFolderMovePath(node.path) !== null}
              canMoveToSubfolder={subfolderMoveOptions(node.path, files).length > 0}
              onRename={() => fileMenuActions.onRename(node.path)}
              onMoveToParentFolder={() => fileMenuActions.onMoveToParentFolder(node.path)}
              onMoveToSubfolder={() => fileMenuActions.onMoveToSubfolder(node.path)}
              onDelete={() => fileMenuActions.onDelete(node.path)}
              className={mergeClassNames(
                "absolute inset-0 hidden items-center justify-end group-hover:inline-flex group-focus-within:inline-flex group-data-[active=true]:inline-flex",
                fileOpen && "[&_summary]:!text-neutral-300 [&_summary]:hover:!bg-neutral-700 [&_summary]:hover:!text-white",
              )}
            />
          )}
        </span>
      </div>
    </li>
  );
}
