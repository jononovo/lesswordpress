import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "./Button";
import { Notice } from "./Notice";

interface ModalDialogProps extends Omit<ComponentProps<"form">, "className"> {
  /** True while the dialog's change is being sent: Escape and the backdrop then leave it open. */
  busy: boolean;
  /** Asks the caller to close the dialog, which it does by no longer rendering it. */
  onClose: () => void;
}

/**
 * Hosted's modal dialog, a form on the native `<dialog>`, so the browser
 * keeps focus inside it and draws the backdrop. It opens when rendered.
 * Escape or a click on the backdrop asks the caller to close it.
 */
export function ModalDialog({ busy, onClose, children, ...formProps }: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(cancelEvent) => {
        if (busy) cancelEvent.preventDefault();
      }}
      // Whenever the browser closes it, the caller stops rendering it, so the two never disagree.
      onClose={onClose}
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget && !busy) onClose();
      }}
      // m-auto centres it, which Tailwind's reset of the browser's dialog margin would otherwise undo.
      className="m-auto w-full max-w-md rounded-lg border border-neutral-200 bg-white p-0 shadow-xl backdrop:bg-neutral-900/40"
    >
      <form className="flex flex-col gap-4 p-6" {...formProps}>
        {children}
      </form>
    </dialog>
  );
}

/**
 * A dialog's send: busy while it runs, then the dialog closes, or it stays
 * open with why the send failed. `submit` is given no send (null) while the
 * dialog lacks what it needs, so Enter in a field doesn't send it early.
 */
export function useModalDialogSend(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  async function submit(submitEvent: FormEvent<HTMLFormElement>, send: (() => Promise<void>) | null) {
    submitEvent.preventDefault();
    if (busy || !send) return;
    setBusy(true);
    setSendError(null);
    try {
      await send();
      onClose();
    } catch (sendFailure) {
      setSendError(builderApiErrorMessage(sendFailure));
      setBusy(false);
    }
  }

  return { busy, sendError, submit };
}

interface ModalDialogFooterProps {
  /** Why the last send failed, or what the dialog still needs, shown above the buttons. */
  sendError: ReactNode;
  busy: boolean;
  /** The submit button works once the dialog has what it needs. */
  canSubmit: boolean;
  submitLabel: string;
  /** The submit button's label while the change is sent, such as "Deleting…". */
  busyLabel: string;
  submitVariant?: ComponentProps<typeof Button>["variant"];
  onCancel: () => void;
}

/** Hosted's dialog footer: why the last send failed, then Cancel and the submit button, both off while sending. */
export function ModalDialogFooter({ sendError, busy, canSubmit, submitLabel, busyLabel, submitVariant, onCancel }: ModalDialogFooterProps) {
  return (
    <>
      {sendError && <Notice tone="error">{sendError}</Notice>}
      <footer className="flex items-center justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant={submitVariant} disabled={busy || !canSubmit}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </footer>
    </>
  );
}
