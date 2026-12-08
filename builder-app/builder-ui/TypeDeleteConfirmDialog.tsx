import { useId, useState, type ReactNode } from "react";
import { Input } from "./Input";
import { ModalDialog, ModalDialogFooter, useModalDialogSend } from "./ModalDialog";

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
  const deletion = useModalDialogSend(onClose);

  const confirmed = confirmText.trim().toLowerCase() === CONFIRM_WORD;

  return (
    <ModalDialog busy={deletion.busy} onClose={onClose} onSubmit={(submitEvent) => deletion.submit(submitEvent, confirmed ? onDelete : null)}>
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

      <ModalDialogFooter
        sendError={deletion.sendError}
        busy={deletion.busy}
        canSubmit={confirmed}
        submitLabel={deleteLabel}
        busyLabel="Deleting…"
        submitVariant="danger"
        onCancel={onClose}
      />
    </ModalDialog>
  );
}
