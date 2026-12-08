import { parseResponse } from "hono/client";
import { useId, useState, type FormEvent } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "../builder-ui/Button";
import { Input } from "../builder-ui/Input";
import { ModalDialog } from "../builder-ui/ModalDialog";
import { Notice } from "../builder-ui/Notice";

interface DeleteSiteDialogProps {
  siteId: string;
  displayName: string;
  onClose: () => void;
  onSiteDeleted: () => Promise<void>;
}

const CONFIRM_WORD = "delete";

/**
 * Hosted's delete confirmation: the person types `delete` before
 * `DELETE /api/builder/sites/:id` runs, with the site's name and id shown
 * so they can check which site goes.
 */
export function DeleteSiteDialog({ siteId, displayName, onClose, onSiteDeleted }: DeleteSiteDialogProps) {
  const confirmInputId = useId();

  const [confirmText, setConfirmText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    <ModalDialog busy={submitting} onClose={onClose} onSubmit={handleSubmit}>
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

      {deleteError && <Notice tone="error">{deleteError}</Notice>}

      <footer className="flex items-center justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" disabled={!confirmed || submitting}>
          {submitting ? "Deleting…" : "Delete site"}
        </Button>
      </footer>
    </ModalDialog>
  );
}
