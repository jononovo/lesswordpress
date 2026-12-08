import { FolderInput, FolderUp, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuItem } from "../builder-ui/DropdownMenu";
import { mergeClassNames } from "../builder-ui/class-names";

interface FileManageMenuProps {
  filePath: string;
  canMoveToParentFolder: boolean;
  canMoveToSubfolder: boolean;
  onRename: () => void;
  onMoveToParentFolder: () => void;
  onMoveToSubfolder: () => void;
  onDelete: () => void;
  /** How the row shows the menu: on hover, focus, or for the open file. */
  className: string;
}

/**
 * Hosted's three-dots menu on a file in the tree: rename, move up a
 * folder, move into a sub-folder, delete. It catches its own clicks and
 * keys, so opening it doesn't also open the file. Its button is a little
 * smaller than the icon menu's, so the row keeps its height.
 */
export function FileManageMenu({
  filePath,
  canMoveToParentFolder,
  canMoveToSubfolder,
  onRename,
  onMoveToParentFolder,
  onMoveToSubfolder,
  onDelete,
  className,
}: FileManageMenuProps) {
  return (
    <span
      className={mergeClassNames("inline-flex [&_summary]:!h-7 [&_summary]:!w-7 [&_summary]:!rounded", className)}
      onClick={(clickEvent) => clickEvent.stopPropagation()}
      onKeyDown={(keyboardEvent) => keyboardEvent.stopPropagation()}
    >
      <DropdownMenu variant="icon" ariaLabel={`Manage ${filePath}`} trigger={<MoreHorizontal className="h-4 w-4" />}>
        <DropdownMenuItem onSelect={onRename}>
          <span className="inline-flex items-center gap-2">
            <Pencil className="h-4 w-4" /> Rename
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!canMoveToParentFolder}
          hint={canMoveToParentFolder ? undefined : "Already at root"}
          onSelect={onMoveToParentFolder}
        >
          <span className="inline-flex items-center gap-2">
            <FolderUp className="h-4 w-4" /> Move to parent folder
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canMoveToSubfolder} hint={canMoveToSubfolder ? undefined : "No sub-folders"} onSelect={onMoveToSubfolder}>
          <span className="inline-flex items-center gap-2">
            <FolderInput className="h-4 w-4" /> Move to sub-folder
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem danger onSelect={onDelete}>
          <span className="inline-flex items-center gap-2">
            <Trash2 className="h-4 w-4" /> Delete file
          </span>
        </DropdownMenuItem>
      </DropdownMenu>
    </span>
  );
}
