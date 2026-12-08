import { useState } from "react";

/**
 * Hosted's pill beside Save while files have unsaved edits: how many, and
 * on hover (or a tap, on touch screens) which ones.
 */
export function UnsavedEditsPill({ unsavedPaths }: { unsavedPaths: string[] }) {
  const [pathListOpen, setPathListOpen] = useState(false);
  return (
    <div className="group relative" onMouseEnter={() => setPathListOpen(true)} onMouseLeave={() => setPathListOpen(false)}>
      <button
        type="button"
        onClick={() => setPathListOpen((listOpen) => !listOpen)}
        className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
        aria-haspopup="true"
        aria-expanded={pathListOpen}
      >
        {unsavedPaths.length} unsaved
      </button>
      {pathListOpen && (
        <div role="tooltip" className="absolute right-0 top-full z-10 mt-1 min-w-[220px] max-w-[360px] rounded border border-neutral-200 bg-white p-2 text-left shadow-lg">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Pending changes</p>
          <ul className="max-h-60 space-y-0.5 overflow-y-auto">
            {unsavedPaths.map((unsavedPath) => (
              <li key={unsavedPath} className="truncate font-mono text-[11px] text-neutral-700" title={unsavedPath}>
                {unsavedPath}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
