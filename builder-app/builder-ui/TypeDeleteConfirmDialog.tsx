import { useId, useState, type FormEvent, type ReactNode } from "react";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "./Button";
import { Input } from "./Input";
import { ModalDialog } from "./ModalDialog";
import { Notice } from "./Notice";

interface TypeDeleteConfirmDialogProps {
  title: string;
  /** What the delete removes, under the title. */
  description: ReactNode;
  /** The delete button's label, such as "Delete site". */
  deleteLabel: string;
  /** Deletes. The dialog closes once it resolves, and shows why when it throws. */
  onDelete: () => Promise<void>;
  onClose: () => void;
  /** Anything else to know before deleting, between the description and the confirmation. */
  children?: ReactNode;
}

const CONFIRM_WORD = "delete";

/**
 * Hosted's confirmation before something is deleted for good: the delete
 * button works once the person has typed `delete`. Deleting a site and
 * deleting a file ask the same way.
 */
export function TypeDeleteConfirmDialog({ title, description, deleteLabel, onDelete, onClose, children }: TypeDeleteConfirmDialogProps) {
  const confirmInputId = useId();

  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmed = confirmText.trim().toLowerCase() === CONFIRM_WORD;

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (!confirmed || deleting) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (deleteFailure) {
      setDeleteError(builderApiErrorMessage(deleteFailure));
      setDeleting(false);
    }
  }

  return (
    <ModalDialog busy={deleting} onClose={onClose} onSubmit={handleSubmit}>
      <header>
        <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
        <p className="mt-1 text-sm text-neutral-600">{description}</p>
      </header>

      {children}

      <div className="flex flex-col gap-1">
        <label htmlFor={confirmInputId} className="text-sm font-medium text-neutral-800">
          Type <code className="font-mono text-red-700">delete</code> to confirm
        </label>
        <Input
          id={confirmInputId}
          value={confirmText}
          onChange={(changeEvent) => setConfirmText(changeEvent.target.value)}
          placeholder="delete"
          autoComplete="off"
          autoFocus
        />
      </div>

      {deleteError && <Notice tone="error">{deleteError}</Notice>}

      <footer className="flex items-center justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={deleting}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" disabled={!confirmed || deleting}>
          {deleting ? "Deleting…" : deleteLabel}
        </Button>
      </footer>
    </ModalDialog>
  );
}
