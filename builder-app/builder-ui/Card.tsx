import type { ComponentProps } from "react";
import { mergeClassNames } from "./class-names";

export function Card({ className, ...cardProps }: ComponentProps<"div">) {
  return <div className={mergeClassNames("rounded-lg border border-neutral-200 bg-white shadow-sm", className)} {...cardProps} />;
}

export function CardHeader({ className, ...cardHeaderProps }: ComponentProps<"div">) {
  return <div className={mergeClassNames("border-b border-neutral-200 px-5 py-4", className)} {...cardHeaderProps} />;
}

export function CardBody({ className, ...cardBodyProps }: ComponentProps<"div">) {
  return <div className={mergeClassNames("px-5 py-4", className)} {...cardBodyProps} />;
}
