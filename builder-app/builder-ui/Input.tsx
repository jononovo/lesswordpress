import type { ComponentProps } from "react";
import { mergeClassNames } from "./class-names";

export function Input({ className, ...inputProps }: ComponentProps<"input">) {
  return (
    <input
      className={mergeClassNames(
        "h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500",
        className,
      )}
      {...inputProps}
    />
  );
}
