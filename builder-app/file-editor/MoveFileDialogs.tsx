import { useId, useState } from "react";
import { Input } from "../builder-ui/Input";
import { ModalDialog, ModalDialogFooter, useModalDialogSend } from "../builder-ui/ModalDialog";
import { folderPathOf, parentFolderLabel, parentFolderMovePath } from "./file-tree";

interface MoveFileDialogProps {
  filePath: string;
  onClose: () => void;
  /** Moves the file; the dialog closes once it resolves and shows why when it throws. */
  onMove: (filePath: string, newPath: string) => Promise<void>;
}

/** Hosted's "Move to parent folder": confirms the move up one folder, showing the new path. */
export function MoveToParentFolderDialog({ filePath, onClose, onMove }: MoveFileDialogProps) {
  const newPath = parentFolderMovePath(filePath);
  const fileMove = useModalDialogSend(onClose);
  return (
    <ModalDialog
      busy={fileMove.busy}
      onClose={onClose}
      onSubmit={(submitEvent) => fileMove.submit(submitEvent, newPath === null ? null : () => onMove(filePath, newPath))}
    >
      <header>
        <h2 className="text-lg font-semibold text-neutral-900">Move to parent folder</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Are you sure you want to move <strong className="font-mono text-neutral-900">{filePath}</strong> into{" "}
          <strong className="font-mono text-neutral-900">{parentFolderLabel(filePath)}</strong>?
        </p>
        {newPath && (
          <p className="mt-2 text-xs text-neutral-500">
            New path: <span className="font-mono text-neutral-700">{newPath}</span>
          </p>
        )}
      </header>
      <ModalDialogFooter
        sendError={fileMove.sendError}
        busy={fileMove.busy}
        canSubmit={newPath !== null}
        submitLabel="Move"
        busyLabel="Moving…"
        onCancel={onClose}
      />
    </ModalDialog>
  );
}

/** Hosted's "Move to sub-folder": the person picks one of the folders inside the file's own folder. */
export function MoveToSubfolderDialog({ filePath, subfolderPaths, onClose, onMove }: MoveFileDialogProps & { subfolderPaths: string[] }) {
  const subfolderChoiceName = useId();
  const [pickedFolderPath, setPickedFolderPath] = useState<string | null>(null);
  const fileMove = useModalDialogSend(onClose);
  const fileName = filePath.slice(filePath.lastIndexOf("/") + 1);
  return (
    <ModalDialog
      busy={fileMove.busy}
      onClose={onClose}
      onSubmit={(submitEvent) =>
        fileMove.submit(submitEvent, pickedFolderPath === null ? null : () => onMove(filePath, `${pickedFolderPath}/${fileName}`))
      }
    >
      <header>
        <h2 className="text-lg font-semibold text-neutral-900">Move to sub-folder</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Pick a destination for <strong className="font-mono text-neutral-900">{filePath}</strong>.
        </p>
      </header>
      <div className="max-h-72 overflow-y-auto rounded-md border border-neutral-200">
        {subfolderPaths.map((subfolderPath) => (
          <label
            key={subfolderPath}
            className="flex cursor-pointer items-center gap-2 border-b border-neutral-100 px-3 py-2 text-sm last:border-b-0 hover:bg-neutral-50"
          >
            <input
              type="radio"
              name={subfolderChoiceName}
              value={subfolderPath}
              checked={pickedFolderPath === subfolderPath}
              onChange={() => setPickedFolderPath(subfolderPath)}
              className="accent-neutral-900"
            />
            <span className="font-mono text-neutral-800">{subfolderPath}</span>
          </label>
        ))}
      </div>
      <ModalDialogFooter
        sendError={fileMove.sendError}
        busy={fileMove.busy}
        canSubmit={pickedFolderPath !== null}
        submitLabel="Move"
        busyLabel="Moving…"
        onCancel={onClose}
      />
    </ModalDialog>
  );
}

/** Hosted's "Rename file": a new name in the same folder, checked as it's typed. */
export function RenameFileDialog({ filePath, existingPaths, onClose, onMove }: MoveFileDialogProps & { existingPaths: string[] }) {
  const folderPath = folderPathOf(filePath);
  const originalName = filePath.slice(filePath.lastIndexOf("/") + 1);
  const [fileName, setFileName] = useState(originalName);
  const fileMove = useModalDialogSend(onClose);

  const trimmedName = fileName.trim();
  const newPath = folderPath ? `${folderPath}/${trimmedName}` : trimmedName;
  const nameUnchanged = trimmedName === originalName;
  const nameProblem =
    trimmedName.length === 0
      ? "Name can't be empty."
      : trimmedName.includes("/")
        ? "Name can't contain `/`. Use Move to change folders."
        : !nameUnchanged && existingPaths.includes(newPath)
          ? `A file already exists at ${newPath}.`
          : null;

  return (
    <ModalDialog
      busy={fileMove.busy}
      onClose={onClose}
      onSubmit={(submitEvent) => fileMove.submit(submitEvent, nameProblem || nameUnchanged ? null : () => onMove(filePath, newPath))}
    >
      <header>
        <h2 className="text-lg font-semibold text-neutral-900">Rename file</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Rename <strong className="font-mono text-neutral-900">{filePath}</strong>.
        </p>
      </header>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-neutral-500">New name</span>
        <Input value={fileName} onChange={(changeEvent) => setFileName(changeEvent.target.value)} autoFocus spellCheck={false} className="font-mono text-sm" />
        {folderPath && (
          <span className="text-xs text-neutral-500">
            In <span className="font-mono text-neutral-700">{folderPath}/</span>
          </span>
        )}
      </label>
      <ModalDialogFooter
        sendError={fileMove.sendError ?? nameProblem}
        busy={fileMove.busy}
        canSubmit={!nameProblem && !nameUnchanged}
        submitLabel="Rename"
        busyLabel="Renaming…"
        onCancel={onClose}
      />
    </ModalDialog>
  );
}
