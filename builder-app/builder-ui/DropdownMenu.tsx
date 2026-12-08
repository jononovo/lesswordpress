import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { mergeClassNames } from "./class-names";

interface DropdownMenuProps {
  /** The trigger's contents. A `button` trigger gets a chevron after them; an `icon` trigger shows them alone. */
  trigger: ReactNode;
  children: ReactNode;
  /**
   * - `button` (default): a dark button with a label and a chevron;
   * - `icon`: a small square icon button, for menus inside cards such as a site's three-dots menu.
   */
  variant?: "button" | "icon";
  /** The trigger's accessible name; an `icon` trigger needs one. */
  ariaLabel?: string;
}

/**
 * Hosted's dropdown menu, on the native `<details>`/`<summary>` disclosure,
 * so the browser keeps it open or closed. A click elsewhere or Escape
 * closes it.
 */
export function DropdownMenu({ trigger, children, variant = "button", ariaLabel }: DropdownMenuProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function closeOnOutsideClick(mouseEvent: globalThis.MouseEvent) {
      const details = detailsRef.current;
      if (!details?.open) return;
      if (mouseEvent.target instanceof Node && details.contains(mouseEvent.target)) return;
      details.open = false;
    }
    function closeOnEscape(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key !== "Escape") return;
      const details = detailsRef.current;
      if (details?.open) details.open = false;
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const isIcon = variant === "icon";

  return (
    <details ref={detailsRef} className="group relative inline-block">
      <summary
        aria-label={ariaLabel}
        className={mergeClassNames(
          "cursor-pointer list-none items-center justify-center transition focus-visible:outline-none focus-visible:ring-2",
          "[&::-webkit-details-marker]:hidden",
          isIcon
            ? "inline-flex h-8 w-8 rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-neutral-300"
            : "inline-flex h-10 gap-2 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:ring-neutral-900",
        )}
      >
        {trigger}
        {!isIcon && (
          <svg aria-hidden="true" className="h-3 w-3 transition-transform group-open:rotate-180" viewBox="0 0 12 12" fill="none">
            <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </summary>
      {/* Not role="menu": that implies arrow-key navigation, which this doesn't have. The items are buttons, reached with Tab. */}
      <div className="absolute right-0 z-30 mt-1 min-w-[12rem] overflow-hidden rounded-md border border-neutral-200 bg-white py-1 shadow-lg">{children}</div>
    </details>
  );
}

interface DropdownMenuItemProps {
  children: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  /** Small grey text at the item's right, such as why it's disabled. */
  hint?: string;
  /** Shows the item in red, for an action that destroys something. */
  danger?: boolean;
}

export function DropdownMenuItem({ children, onSelect, disabled, hint, danger }: DropdownMenuItemProps) {
  const selectItem = (clickEvent: MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const details = clickEvent.currentTarget.closest("details");
    if (details) details.open = false;
    onSelect();
  };
  return (
    <button
      type="button"
      onClick={selectItem}
      disabled={disabled}
      className={mergeClassNames(
        "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition",
        disabled ? "cursor-not-allowed text-neutral-400" : danger ? "text-red-700 hover:bg-red-50" : "text-neutral-800 hover:bg-neutral-100",
      )}
    >
      <span>{children}</span>
      {hint && <span className="text-xs text-neutral-400">{hint}</span>}
    </button>
  );
}
