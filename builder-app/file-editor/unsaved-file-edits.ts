/**
 * A file editor's unsaved edits, kept in this browser as hosted keeps
 * them, so a reload or a closed tab doesn't lose them: path → text, under
 * one key per editor (a site's files, or Master Files).
 */
const UNSAVED_FILE_EDITS_STORAGE_KEY_PREFIX = "builder.file-editor.unsaved-edits.";

/** The edits kept for the editor; none when there are none or they can't be read. */
export function readUnsavedFileEdits(editorKey: string): Map<string, string> {
  try {
    const storedEdits: unknown = JSON.parse(localStorage.getItem(UNSAVED_FILE_EDITS_STORAGE_KEY_PREFIX + editorKey) ?? "[]");
    return new Map(Array.isArray(storedEdits) ? storedEdits.filter(isUnsavedFileEdit) : []);
  } catch {
    return new Map();
  }
}

/** Keeps the editor's edits; with none left (saved or discarded), nothing stays behind to come back later. */
export function keepUnsavedFileEdits(editorKey: string, unsavedEdits: ReadonlyMap<string, string>): void {
  const storageKey = UNSAVED_FILE_EDITS_STORAGE_KEY_PREFIX + editorKey;
  try {
    if (unsavedEdits.size === 0) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, JSON.stringify([...unsavedEdits]));
  } catch {
    // Storage is full or turned off: the edits stay in memory for this visit.
  }
}

function isUnsavedFileEdit(storedEdit: unknown): storedEdit is [string, string] {
  return Array.isArray(storedEdit) && storedEdit.length === 2 && typeof storedEdit[0] === "string" && typeof storedEdit[1] === "string";
}
