import type { ComponentProps, ReactNode } from "react";
import { mergeClassNames } from "./class-names";

type NoticeTone = "info" | "warn" | "error" | "success";

const NOTICE_TONE_CLASSES: Record<NoticeTone, string> = {
  info: "bg-blue-50 text-blue-900 border-blue-200",
  warn: "bg-amber-50 text-amber-900 border-amber-200",
  error: "bg-red-50 text-red-900 border-red-200",
  success: "bg-emerald-50 text-emerald-900 border-emerald-200",
};

interface NoticeProps extends Omit<ComponentProps<"div">, "title"> {
  tone?: NoticeTone;
  title?: ReactNode;
}

export function Notice({ tone = "info", title, className, children, ...noticeProps }: NoticeProps) {
  return (
    <div className={mergeClassNames("rounded-md border px-4 py-3 text-sm", NOTICE_TONE_CLASSES[tone], className)} {...noticeProps}>
      {title && <p className="mb-1 font-semibold">{title}</p>}
      {children}
    </div>
  );
}
