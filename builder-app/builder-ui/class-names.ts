import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names, conditional ones included; a later Tailwind class wins over an earlier one it conflicts with. Hosted calls it `cn`. */
export function mergeClassNames(...classValues: ClassValue[]): string {
  return twMerge(clsx(classValues));
}
