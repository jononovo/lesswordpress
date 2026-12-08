import { lazy, Suspense } from "react";
import type { CodeEditorProps } from "./MonacoCodeEditor";

const MonacoCodeEditor = lazy(() => import("./MonacoCodeEditor").then((monacoModule) => ({ default: monacoModule.MonacoCodeEditor })));

/** The file editor's Monaco, loaded only when a screen opens a file, so the builder's first load stays small. */
export function CodeEditor(codeEditorProps: CodeEditorProps) {
  return (
    <Suspense fallback={<CodeEditorLoading />}>
      <MonacoCodeEditor {...codeEditorProps} />
    </Suspense>
  );
}

/** Shown while Monaco loads, as hosted shows it. */
export function CodeEditorLoading() {
  return <div className="flex h-full w-full items-center justify-center text-sm text-neutral-500">Loading editor…</div>;
}
