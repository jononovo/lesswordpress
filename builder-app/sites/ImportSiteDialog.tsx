import { useState, type ReactNode } from "react";
import { MAX_UPLOADED_SITE_BYTES } from "../../builder-worker/site-files/uploaded-site-file-limits";
import { Button } from "../builder-ui/Button";
import { mergeClassNames } from "../builder-ui/class-names";
import { formatByteSize } from "../builder-ui/format-byte-size";
import { ModalDialog, ModalDialogFooter, ModalDialogHeader, useModalDialogSend } from "../builder-ui/ModalDialog";
import { Notice } from "../builder-ui/Notice";
import { NewSiteFields, useNewSiteFields } from "./NewSiteFields";

interface ImportSiteDialogProps {
  onClose: () => void;
  onSiteImported: () => Promise<void>;
}

type PickedBundleKind = "folder" | "zip";

interface ImportedSite {
  id: string;
  fileCount: number;
  warnings: string[];
}

const PICKER_INPUT_CLASSES =
  "block w-full text-sm text-neutral-700 file:mr-3 file:rounded file:border-0 file:bg-neutral-900 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:bg-neutral-800";

/**
 * Hosted's "Add new site → Import" dialog: a new site from a folder of
 * files (the default) or a site zip, with the same Site ID, Display name
 * and Domains as "From template". The files are read and uploaded in the
 * browser, then the site is made; the dialog then shows what was imported,
 * with the API's warnings. The new site waits to be put online, as one
 * made from the template does.
 */
export function ImportSiteDialog({ onClose, onSiteImported }: ImportSiteDialogProps) {
  const newSiteFields = useNewSiteFields();
  const [pickedBundleKind, setPickedBundleKind] = useState<PickedBundleKind>("folder");
  const [pickedFiles, setPickedFiles] = useState<File[]>([]);
  const [importedSite, setImportedSite] = useState<ImportedSite | null>(null);
  const siteImport = useModalDialogSend(() => void onSiteImported());

  async function importSite() {
    if (pickedFiles.length === 0) throw new Error(pickedBundleKind === "folder" ? "Pick a folder to import." : "Pick a .zip file to import.");
    // Reading and uploading carries the site zip rules and fflate, so they load only when a site is imported.
    const { importPickedSiteBundle } = await import("../site-zips/picked-site-bundle-uploads");
    try {
      setImportedSite(
        await importPickedSiteBundle(
          newSiteFields.newSite(),
          pickedBundleKind === "folder" ? { kind: "folder", files: pickedFiles } : { kind: "zip", file: pickedFiles[0]! },
        ),
      );
    } catch (importError) {
      newSiteFields.showSiteIdTakenBy(importError);
      throw importError;
    }
  }

  function pickBundleKind(bundleKind: PickedBundleKind) {
    if (bundleKind === pickedBundleKind) return;
    setPickedBundleKind(bundleKind);
    setPickedFiles([]);
  }

  return (
    <ModalDialog
      busy={siteImport.busy}
      onClose={onClose}
      onSubmit={(submitEvent) => siteImport.submit(submitEvent, newSiteFields.siteIdRefused ? null : importSite)}
    >
      {importedSite ? (
        <ImportedSitePanel importedSite={importedSite} onDone={onClose} />
      ) : (
        <>
          <ModalDialogHeader
            title="Import a site"
            description="Create a new site from a folder of files or a .zip bundle."
            busy={siteImport.busy}
            onClose={onClose}
          />
          <NewSiteFields newSiteFields={newSiteFields} siteIdPlaceholder="my-imported-site" displayNamePlaceholder="My Imported Site" />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-neutral-800">Source</span>
            <div className="inline-flex w-fit overflow-hidden rounded-md border border-neutral-200 text-sm" role="tablist" aria-label="Upload source">
              <BundleKindTab active={pickedBundleKind === "folder"} onClick={() => pickBundleKind("folder")}>
                Folder
              </BundleKindTab>
              <BundleKindTab active={pickedBundleKind === "zip"} onClick={() => pickBundleKind("zip")}>
                Zip file
              </BundleKindTab>
            </div>
            {pickedBundleKind === "folder" ? (
              <FolderPicker pickedFiles={pickedFiles} onPick={setPickedFiles} />
            ) : (
              <ZipPicker pickedZip={pickedFiles[0] ?? null} onPick={setPickedFiles} />
            )}
            <p className="text-xs text-neutral-500">
              {MAX_UPLOADED_SITE_BYTES / (1024 * 1024)} MB total upload limit. Files outside the allowed types will be rejected.
            </p>
          </div>

          <ModalDialogFooter
            sendError={siteImport.sendError}
            busy={siteImport.busy}
            canSubmit={newSiteFields.readyToSend && pickedFiles.length > 0}
            submitLabel="Import site"
            busyLabel="Importing…"
            onCancel={onClose}
          />
        </>
      )}
    </ModalDialog>
  );
}

function BundleKindTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={mergeClassNames("px-3 py-1.5 transition-colors", active ? "bg-neutral-900 text-white" : "bg-white text-neutral-700 hover:bg-neutral-50")}
    >
      {children}
    </button>
  );
}

function FolderPicker({ pickedFiles, onPick }: { pickedFiles: File[]; onPick: (pickedFiles: File[]) => void }) {
  const totalBytes = pickedFiles.reduce((byteCount, pickedFile) => byteCount + pickedFile.size, 0);
  const pickedFolderName = pickedFiles[0]?.webkitRelativePath.split("/")[0];
  return (
    <div className="rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-3">
      <input
        // React has no prop for the folder picker's attributes.
        ref={(folderInput) => {
          folderInput?.setAttribute("webkitdirectory", "");
          folderInput?.setAttribute("directory", "");
        }}
        type="file"
        multiple
        onChange={(changeEvent) => onPick(changeEvent.target.files ? [...changeEvent.target.files] : [])}
        className={PICKER_INPUT_CLASSES}
      />
      {pickedFiles.length > 0 ? (
        <p className="mt-2 text-xs text-neutral-600">
          {pickedFiles.length} file{pickedFiles.length === 1 ? "" : "s"} selected · {formatByteSize(totalBytes)}
          {pickedFolderName && (
            <>
              {" "}
              · root: <code>{pickedFolderName}</code>
            </>
          )}
        </p>
      ) : (
        <p className="mt-2 text-xs text-neutral-500">
          Pick the folder containing your site (e.g. a folder with <code>pages/index.html</code> inside).
        </p>
      )}
    </div>
  );
}

function ZipPicker({ pickedZip, onPick }: { pickedZip: File | null; onPick: (pickedFiles: File[]) => void }) {
  return (
    <div className="rounded-md border border-dashed border-neutral-300 bg-neutral-50 p-3">
      <input
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        onChange={(changeEvent) => onPick(changeEvent.target.files?.[0] ? [changeEvent.target.files[0]] : [])}
        className={PICKER_INPUT_CLASSES}
      />
      {pickedZip ? (
        <p className="mt-2 text-xs text-neutral-600">
          <code>{pickedZip.name}</code> · {formatByteSize(pickedZip.size)}
        </p>
      ) : (
        <p className="mt-2 text-xs text-neutral-500">Pick a single .zip file. A wrapping master folder will be detected and stripped automatically.</p>
      )}
    </div>
  );
}

/** Hosted's success panel: the new site's id, how many files it has, and the API's warnings. */
function ImportedSitePanel({ importedSite, onDone }: { importedSite: ImportedSite; onDone: () => void }) {
  return (
    <>
      <header>
        <h2 className="text-lg font-semibold text-neutral-900">Site imported</h2>
        <p className="mt-1 text-sm text-neutral-600">
          <strong>{importedSite.id}</strong> created with {importedSite.fileCount} file{importedSite.fileCount === 1 ? "" : "s"}.
        </p>
      </header>
      {importedSite.warnings.length > 0 && (
        <Notice tone="warn">
          <ul className="list-disc space-y-1 pl-5">
            {importedSite.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      )}
      <footer className="flex items-center justify-end pt-2">
        <Button type="button" onClick={onDone}>
          Done
        </Button>
      </footer>
    </>
  );
}
