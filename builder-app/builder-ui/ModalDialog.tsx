import { useEffect, useRef, type ComponentProps } from "react";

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
