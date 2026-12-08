import { TypeDeleteConfirmDialog } from "../builder-ui/TypeDeleteConfirmDialog";

interface DeleteFileDialogProps {
  filePath: string;
  onClose: () => void;
  onDelete: (filePath: string) => Promise<void>;
}

/** Hosted's delete confirmation for a file in the tree, asked as a site's is. */
export function DeleteFileDialog({ filePath, onClose, onDelete }: DeleteFileDialogProps) {
  return (
    <TypeDeleteConfirmDialog
      title="Delete file"
      description={
        <>
          This permanently removes <strong className="font-mono text-neutral-900">{filePath}</strong>. This cannot be undone.
        </>
      }
      deleteLabel="Delete file"
      onDelete={() => onDelete(filePath)}
      onClose={onClose}
    />
  );
}
