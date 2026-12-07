import { parseResponse } from "hono/client";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "../builder-ui/Button";
import { Input } from "../builder-ui/Input";

interface DeleteSiteDialogProps {
  open: boolean;
  siteId: string;
  displayName: string;
  onClose: () => void;
  onSiteDeleted: () => Promise<void>;
}

const CONFIRM_WORD = "delete";

/**
 * Hosted's delete confirmation: the person types `delete` before
 * `DELETE /api/builder/sites/:id` runs, with the site's name and id shown
 * so they can check which site goes. The backdrop and Escape close it.
 */
export function DeleteSiteDialog({ open, siteId, displayName, onClose, onSiteDeleted }: DeleteSiteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmInputId = useId();

  const [confirmText, setConfirmText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Start over whenever the dialog opens, or opens for another site.
  useEffect(() => {
    if (!open) return;
    setConfirmText("");
    setSubmitting(false);
    setDeleteError(null);
  }, [open, siteId]);

  const handleClose = useCallback(() => {
    if (submitting) return;
    onClose();
  }, [submitting, onClose]);

  const handleBackdropClick = useCallback(
    (clickEvent: MouseEvent<HTMLDialogElement>) => {
      if (clickEvent.target === dialogRef.current) handleClose();
    },
    [handleClose],
  );

  const confirmed = confirmText.trim().toLowerCase() === CONFIRM_WORD;

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (!confirmed || submitting) return;
    setDeleteError(null);
    setSubmitting(true);
    try {
      await parseResponse(builderApiClient.sites[":siteId"].$delete({ param: { siteId } }));
      onClose();
      void onSiteDeleted();
    } catch (deleteFailure) {
      setDeleteError(builderApiErrorMessage(deleteFailure));
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className="m-auto w-full max-w-md rounded-lg border border-neutral-200 bg-white p-0 shadow-xl backdrop:bg-neutral-900/40"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
        <header>
          <h2 className="text-lg font-semibold text-neutral-900">Delete site</h2>
          <p className="mt-1 text-sm text-neutral-600">
            This permanently removes <strong className="text-neutral-900">{displayName}</strong>{" "}
            <span className="font-mono text-xs text-neutral-500">({siteId})</span> and all of its uploaded files. This cannot be undone.
          </p>
        </header>

        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Form submissions for this site will be kept as historical records.
        </div>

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

        {deleteError && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{deleteError}</div>}

        <footer className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" disabled={!confirmed || submitting}>
            {submitting ? "Deleting…" : "Delete site"}
          </Button>
        </footer>
      </form>
    </dialog>
  );
}
