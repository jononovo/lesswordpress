import { Code2, Eye, FilePlus, Files, Loader2, Save, Sparkles, Upload } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { MAX_BINARY_SITE_FILE_BYTES } from "../../builder-worker/site-files/site-file-size-limits";
import { escapeHtml } from "../../site-renderer/html-writing";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Button } from "../builder-ui/Button";
import { Input } from "../builder-ui/Input";
import { Notice } from "../builder-ui/Notice";
import { mergeClassNames } from "../builder-ui/class-names";
import type { StitchFileAccess } from "../stitch/stitch-tools";
import { CodeEditor } from "./CodeEditor";
import { DeleteFileDialog } from "./DeleteFileDialog";
import { FileTree } from "./FileTree";
import { MoveToParentFolderDialog, MoveToSubfolderDialog, RenameFileDialog } from "./MoveFileDialogs";
import { UnsavedEditsPill } from "./UnsavedEditsPill";
import { folderPathOf, folderPathsOf, subfolderMoveOptions, type EditorFile } from "./file-tree";
import { keepUnsavedFileEdits, readUnsavedFileEdits } from "./unsaved-file-edits";

/** What a preview of the open file draws from: the files as listed, and every unsaved edit. */
interface FilePreview<ListedFile extends EditorFile> {
  files: ListedFile[];
  unsavedEdits: ReadonlyMap<string, string>;
  openFilePath: string;
  /** The Preview tab spins while the preview draws. */
  onDrawingChange: (drawing: boolean) => void;
}

/** A site's changes to its files besides saving them, which Master Files doesn't have; each `can…` says whether the member may make it. */
interface SiteFileChanges {
  canCreateFile: (filePath: string) => boolean;
  canUploadFiles: boolean;
  uploadFile: (filePath: string, upload: Blob) => Promise<void>;
  canMoveOrDeleteFile: (filePath: string) => boolean;
  moveFile: (filePath: string, newPath: string) => Promise<void>;
  deleteFile: (filePath: string) => Promise<void>;
}

interface FileEditorProps<ListedFile extends EditorFile> {
  /** Names the editor's unsaved edits in this browser: one per site, one for Master Files. */
  editorKey: string;
  listFiles: () => Promise<ListedFile[]>;
  readFileText: (listedFile: ListedFile) => Promise<string>;
  /** Saves a file's text. A new file is saved empty, as hosted creates it. */
  saveFileText: (filePath: string, fileText: string) => Promise<void>;
  /** A file the member can't change opens read-only. */
  canEditFile: (filePath: string) => boolean;
  /** The site is locked: Save and Upload are off, as in hosted. */
  siteLocked?: boolean;
  siteFileChanges?: SiteFileChanges;
  /** Loads again what a change to the files can change, such as the site's draft. */
  onFilesChanged?: () => Promise<void>;
  /** Draws the open file's page; without it, as in Master Files, Preview shows the file's text. */
  renderPreview?: (filePreview: FilePreview<ListedFile>) => ReactNode;
  /** Draws Stitch in a tab beside Files, with the files as it reaches them; Master Files has none. */
  renderStitchPanel?: (stitchFileAccess: StitchFileAccess) => ReactNode;
}

type FileDialog = { kind: "rename" | "move-to-parent-folder" | "move-to-subfolder" | "delete"; filePath: string };

/** The paths the new-file box suggests: a page, or a news post where only news may be created (a locked site, a news contributor). */
const NEW_PAGE_PATH_EXAMPLE = "pages/about.html";
const NEW_NEWS_POST_PATH_EXAMPLE = "pages/news/your-post.html";

const LEFT_COLUMN_TAB_CLASSES = "flex-1 justify-center font-semibold uppercase tracking-wide";

/**
 * Hosted's file editor: the file tree beside Monaco, with Code and Preview,
 * unsaved edits across files kept in this browser until Save or Discard,
 * and, for a site, new files, uploads, moves and deletes. The Files screen
 * and Master Files both use it, each with its own list, read and save.
 */
export function FileEditor<ListedFile extends EditorFile>(fileEditorProps: FileEditorProps<ListedFile>) {
  const fileList = useBuilderApiData(fileEditorProps.listFiles, fileEditorProps.editorKey);
  if (!fileList.data) {
    return <div className="flex-1 overflow-y-auto p-6">{fileList.loadError && <Notice tone="error">{fileList.loadError}</Notice>}</div>;
  }
  return <LoadedFileEditor {...fileEditorProps} files={fileList.data} fileListError={fileList.loadError} reloadFiles={fileList.reload} />;
}

interface LoadedFileEditorProps<ListedFile extends EditorFile> extends FileEditorProps<ListedFile> {
  files: ListedFile[];
  /** Why the list last failed to load again; the editor keeps the list it has. */
  fileListError: string | undefined;
  reloadFiles: () => Promise<void>;
}

function LoadedFileEditor<ListedFile extends EditorFile>({
  editorKey,
  files,
  fileListError,
  reloadFiles,
  readFileText,
  saveFileText,
  canEditFile,
  siteLocked = false,
  siteFileChanges,
  onFilesChanged,
  renderPreview,
  renderStitchPanel,
}: LoadedFileEditorProps<ListedFile>) {
  const [searchParams] = useSearchParams();
  const [leftColumnTab, setLeftColumnTab] = useState<"files" | "stitch">("files");
  // Stitch loads when its tab first opens, then stays, so its chat lasts while Files is shown.
  const [stitchOpened, setStitchOpened] = useState(false);
  const [activePath, setActivePath] = useState(() => initialOpenFilePath(files, searchParams.get("path")));
  const [expandedFolders, setExpandedFolders] = useState(() => new Set(activePath ? folderPathsOf(activePath) : []));
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  // Every unsaved edit, open file or not: the tree's dots, the pill, Save and Discard all read this one map.
  const [unsavedEdits, setUnsavedEdits] = useState(() => readUnsavedFileEdits(editorKey));
  const [openFileReloads, setOpenFileReloads] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [creatingPath, setCreatingPath] = useState("");
  const [fileDialog, setFileDialog] = useState<FileDialog | null>(null);
  // News's View link opens an article in Preview (`?view=preview`).
  const [view, setView] = useState<"code" | "preview">(() => (renderPreview && searchParams.get("view") === "preview" ? "preview" : "code"));
  const [previewDrawing, setPreviewDrawing] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const hasUnsavedEdits = unsavedEdits.size > 0;
  const unsavedPaths = useMemo(() => new Set(unsavedEdits.keys()), [unsavedEdits]);

  useEffect(() => keepUnsavedFileEdits(editorKey, unsavedEdits), [editorKey, unsavedEdits]);

  // The browser asks before the page closes with unsaved edits, as other editors do, though the edits are kept either way.
  useEffect(() => {
    if (!hasUnsavedEdits) return;
    const askBeforeLeaving = (beforeUnloadEvent: BeforeUnloadEvent) => beforeUnloadEvent.preventDefault();
    window.addEventListener("beforeunload", askBeforeLeaving);
    return () => window.removeEventListener("beforeunload", askBeforeLeaving);
  }, [hasUnsavedEdits]);

  const readListedFileText = useEffectEvent((filePath: string) => {
    const listedFile = files.find((file) => file.path === filePath);
    return listedFile ? readFileText(listedFile) : Promise.reject(new Error(`Failed to load ${filePath}`));
  });
  const unsavedEditOf = useEffectEvent((filePath: string) => unsavedEdits.get(filePath));

  // Opening a file reads what's saved, and shows the file's unsaved edit when it has one.
  useEffect(() => {
    if (!activePath) return;
    let fileStillOpen = true;
    setLoading(true);
    setError(null);
    readListedFileText(activePath)
      .then(
        (fileText) => {
          if (!fileStillOpen) return;
          setSavedContent(fileText);
          setContent(unsavedEditOf(activePath) ?? fileText);
        },
        (readFailure) => {
          if (fileStillOpen) setError(builderApiErrorMessage(readFailure));
        },
      )
      .finally(() => {
        if (fileStillOpen) setLoading(false);
      });
    return () => {
      fileStillOpen = false;
    };
  }, [activePath, openFileReloads]);

  function editOpenFile(fileText: string) {
    setContent(fileText);
    if (!activePath) return;
    setUnsavedEdits((previousEdits) => {
      const nextEdits = new Map(previousEdits);
      // A file typed back to what's saved has no unsaved edit.
      if (fileText === savedContent) nextEdits.delete(activePath);
      else nextEdits.set(activePath, fileText);
      return nextEdits;
    });
  }

  function expandFolders(folderPaths: string[]) {
    if (folderPaths.length > 0) setExpandedFolders((previousFolders) => new Set([...previousFolders, ...folderPaths]));
  }

  function toggleFolder(folderPath: string) {
    setExpandedFolders((previousFolders) => {
      const nextFolders = new Set(previousFolders);
      if (!nextFolders.delete(folderPath)) nextFolders.add(folderPath);
      return nextFolders;
    });
  }

  async function reloadAfterChange() {
    await Promise.all([reloadFiles(), onFilesChanged?.()]);
  }

  async function saveUnsavedEdits() {
    const savedEdits = [...unsavedEdits];
    if (savedEdits.length === 0) return;
    setSaving(true);
    setError(null);
    setInfo(null);
    const saveResults = await Promise.allSettled(savedEdits.map(([filePath, fileText]) => saveFileText(filePath, fileText)));
    const savedPaths = new Set<string>();
    const saveFailures: string[] = [];
    saveResults.forEach((saveResult, editIndex) => {
      const [filePath] = savedEdits[editIndex]!;
      if (saveResult.status === "fulfilled") savedPaths.add(filePath);
      else saveFailures.push(`${filePath}: ${builderApiErrorMessage(saveResult.reason)}`);
    });
    if (savedPaths.size > 0) {
      const savedTextByPath = new Map(savedEdits);
      // An edit typed while the save was on its way differs from what was saved, so it stays unsaved.
      setUnsavedEdits((previousEdits) => {
        const nextEdits = new Map(previousEdits);
        for (const savedPath of savedPaths) {
          if (nextEdits.get(savedPath) === savedTextByPath.get(savedPath)) nextEdits.delete(savedPath);
        }
        return nextEdits;
      });
      if (activePath && savedPaths.has(activePath)) setSavedContent(savedTextByPath.get(activePath)!);
    }
    if (saveFailures.length > 0) setError(saveFailures.join("\n"));
    else setInfo(savedPaths.size === 1 ? "Saved." : `Saved ${savedPaths.size} files.`);
    setSaving(false);
    void reloadAfterChange();
  }

  function discardUnsavedEdits() {
    const unsavedCount = unsavedEdits.size;
    if (unsavedCount === 0) return;
    if (!confirm(`Discard ${unsavedCount} unsaved change${unsavedCount === 1 ? "" : "s"}? This can't be undone.`)) return;
    setUnsavedEdits(new Map());
    setInfo(null);
    setError(null);
    // The open file goes back to what's saved.
    setOpenFileReloads((reloads) => reloads + 1);
  }

  /** Saves a new file, then opens it in the tree: New file, and Stitch's createFile. */
  async function saveNewFile(filePath: string, fileText: string) {
    await saveFileText(filePath, fileText);
    await reloadAfterChange();
    expandFolders(folderPathsOf(filePath));
    setActivePath(filePath);
  }

  async function createFile() {
    const filePath = creatingPath.trim();
    if (!filePath) return;
    // Creating saves the file empty, so a path that's taken would lose that file's content.
    if (files.some((file) => file.path === filePath)) {
      setError(`A file already exists at ${filePath}.`);
      return;
    }
    setError(null);
    try {
      await saveNewFile(filePath, "");
    } catch (createFailure) {
      setError(builderApiErrorMessage(createFailure));
      return;
    }
    setCreatingPath("");
  }

  /** The files as Stitch's tools reach them: as the editor shows them, with edits going where typing would. */
  const stitchFileAccess: StitchFileAccess = {
    filePaths: files.map((file) => file.path),
    openFile: activePath ? { path: activePath, text: content } : null,
    readFileText: async (filePath) => {
      if (filePath === activePath) return content;
      const unsavedEdit = unsavedEdits.get(filePath);
      if (unsavedEdit !== undefined) return unsavedEdit;
      const listedFile = files.find((file) => file.path === filePath);
      if (!listedFile) throw new Error(`There's no file at ${filePath}.`);
      return readFileText(listedFile);
    },
    canEditFile,
    canCreateFile: (filePath) => siteFileChanges?.canCreateFile(filePath) ?? false,
    editFile: (filePath, fileText) => {
      if (filePath === activePath) editOpenFile(fileText);
      else setUnsavedEdits((previousEdits) => new Map(previousEdits).set(filePath, fileText));
    },
    createFile: saveNewFile,
  };

  // Uploads go into the open file's folder: with `images/logo.png` open, they land in `images/`.
  async function uploadFiles(changes: SiteFileChanges, uploads: File[]) {
    setError(null);
    setUploading(true);
    try {
      const uploadFolderPath = activePath ? folderPathOf(activePath) : "";
      for (const upload of uploads) {
        await changes.uploadFile(uploadFolderPath ? `${uploadFolderPath}/${upload.name}` : upload.name, upload);
      }
      await reloadAfterChange();
    } catch (uploadFailure) {
      setError(builderApiErrorMessage(uploadFailure));
    } finally {
      setUploading(false);
    }
  }

  async function moveFile(changes: SiteFileChanges, filePath: string, newPath: string) {
    if (filePath === newPath) return;
    if (files.some((file) => file.path === newPath)) throw new Error(`A file already exists at ${newPath}.`);
    setError(null);
    await changes.moveFile(filePath, newPath);
    setUnsavedEdits((previousEdits) => {
      const unsavedEdit = previousEdits.get(filePath);
      if (unsavedEdit === undefined) return previousEdits;
      const nextEdits = new Map(previousEdits);
      nextEdits.delete(filePath);
      nextEdits.set(newPath, unsavedEdit);
      return nextEdits;
    });
    expandFolders(folderPathsOf(newPath));
    // The moved file is read from the list, so the list has to know its new path first.
    await reloadAfterChange();
    if (activePath === filePath) setActivePath(newPath);
  }

  async function deleteFile(changes: SiteFileChanges, filePath: string) {
    setError(null);
    await changes.deleteFile(filePath);
    if (activePath === filePath) {
      setActivePath(null);
      setContent("");
      setSavedContent("");
    }
    setUnsavedEdits((previousEdits) => {
      if (!previousEdits.has(filePath)) return previousEdits;
      const nextEdits = new Map(previousEdits);
      nextEdits.delete(filePath);
      return nextEdits;
    });
    void reloadAfterChange();
  }

  const closeFileDialog = () => setFileDialog(null);
  const canCreatePath = siteFileChanges !== undefined && creatingPath.trim().length > 0 && siteFileChanges.canCreateFile(creatingPath.trim());
  const shownError = error ?? fileListError;

  return (
    <div className="flex flex-1 overflow-hidden">
      <div className="flex w-72 shrink-0 flex-col border-r border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-3 py-2">
          {renderStitchPanel ? (
            <div role="tablist" className="inline-flex h-8 w-full items-center rounded-md border border-neutral-300 bg-neutral-100 p-0.5 text-xs">
              <EditorViewTab className={LEFT_COLUMN_TAB_CLASSES} selected={leftColumnTab === "files"} onSelect={() => setLeftColumnTab("files")}>
                <Files className="h-3.5 w-3.5" /> Files
              </EditorViewTab>
              <EditorViewTab
                className={LEFT_COLUMN_TAB_CLASSES}
                selected={leftColumnTab === "stitch"}
                onSelect={() => {
                  setLeftColumnTab("stitch");
                  setStitchOpened(true);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" /> Stitch
              </EditorViewTab>
            </div>
          ) : (
            <p className="flex items-center gap-2 px-1 py-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              <Files className="h-4 w-4" /> Files
            </p>
          )}
        </div>
        {/* Hidden rather than unmounted, as hosted does, so the tree and the chat keep their place. */}
        {renderStitchPanel && stitchOpened && (
          <div className={mergeClassNames("flex min-h-0 flex-1 flex-col", leftColumnTab !== "stitch" && "hidden")}>{renderStitchPanel(stitchFileAccess)}</div>
        )}
        <div className={mergeClassNames("flex min-h-0 flex-1 flex-col", leftColumnTab !== "files" && "hidden")}>
          {siteFileChanges && (
            <div className="border-b border-neutral-200 px-3 py-2">
              <div className="flex gap-2">
                <Input
                  placeholder={siteFileChanges.canCreateFile(NEW_PAGE_PATH_EXAMPLE) ? NEW_PAGE_PATH_EXAMPLE : NEW_NEWS_POST_PATH_EXAMPLE}
                  value={creatingPath}
                  onChange={(changeEvent) => setCreatingPath(changeEvent.target.value)}
                  className="h-8 text-xs"
                  onKeyDown={(keyboardEvent) => {
                    if (keyboardEvent.key === "Enter" && canCreatePath) void createFile();
                  }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void createFile()}
                  disabled={!canCreatePath}
                  aria-label="Create file"
                  title={siteLocked && !canCreatePath ? "Site is locked. Only new files under pages/news/ can be created." : undefined}
                >
                  <FilePlus className="h-4 w-4" />
                </Button>
                {siteFileChanges.canUploadFiles && (
                  <>
                    <input
                      ref={uploadInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(changeEvent) => {
                        const uploads = [...(changeEvent.target.files ?? [])];
                        changeEvent.target.value = "";
                        if (uploads.length > 0) void uploadFiles(siteFileChanges, uploads);
                      }}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => uploadInputRef.current?.click()}
                      disabled={siteLocked || uploading}
                      aria-label="Upload files"
                      title={siteLocked ? "Site is locked." : `Upload files into the selected folder (${MAX_BINARY_SITE_FILE_BYTES / (1024 * 1024)} MB each)`}
                    >
                      <Upload className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
          <FileTree
            files={files}
            activePath={activePath}
            expandedFolders={expandedFolders}
            unsavedPaths={unsavedPaths}
            onToggleFolder={toggleFolder}
            onSelectFile={setActivePath}
            fileMenuActions={
              siteFileChanges && {
                hasFileMenu: siteFileChanges.canMoveOrDeleteFile,
                onRename: (filePath) => setFileDialog({ kind: "rename", filePath }),
                onMoveToParentFolder: (filePath) => setFileDialog({ kind: "move-to-parent-folder", filePath }),
                onMoveToSubfolder: (filePath) => setFileDialog({ kind: "move-to-subfolder", filePath }),
                onDelete: (filePath) => setFileDialog({ kind: "delete", filePath }),
              }
            }
          />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-2">
          <p className="truncate font-mono text-xs text-neutral-700">{activePath ?? "Select a file"}</p>
          <div className="flex items-center gap-2">
            <div role="tablist" aria-label="Editor view" className="inline-flex h-8 items-center rounded-md border border-neutral-300 bg-neutral-100 p-0.5 text-sm">
              <EditorViewTab selected={view === "code"} onSelect={() => setView("code")}>
                <Code2 className="h-4 w-4" /> Code
              </EditorViewTab>
              <EditorViewTab selected={view === "preview"} disabled={!activePath} onSelect={() => setView("preview")}>
                {view === "preview" && previewDrawing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Preview
              </EditorViewTab>
            </div>
            {info && <span className="text-xs text-emerald-700">{info}</span>}
            {hasUnsavedEdits && <UnsavedEditsPill unsavedPaths={[...unsavedPaths].sort()} />}
            {hasUnsavedEdits && (
              <Button size="sm" variant="secondary" onClick={discardUnsavedEdits} disabled={saving} title="Discard all unsaved changes">
                Discard
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => void saveUnsavedEdits()}
              disabled={!hasUnsavedEdits || saving || siteLocked}
              title={siteLocked ? "Site is locked." : undefined}
            >
              <Save className="h-4 w-4" />
              {saving ? `Saving ${unsavedEdits.size}…` : hasUnsavedEdits ? (unsavedEdits.size === 1 ? "Save" : `Save (${unsavedEdits.size})`) : "Saved"}
            </Button>
          </div>
        </div>
        {shownError && (
          <div className="px-4 pt-3">
            <Notice tone="error">{shownError}</Notice>
          </div>
        )}
        <div className="flex-1">
          {activePath ? (
            view === "preview" ? (
              renderPreview ? (
                renderPreview({ files, unsavedEdits, openFilePath: activePath, onDrawingChange: setPreviewDrawing })
              ) : (
                <iframe key={activePath} srcDoc={fileTextDocument(content)} title="Raw preview" sandbox="" className="h-full w-full border-0 bg-white" />
              )
            ) : loading ? (
              <div className="flex h-full items-center justify-center text-sm text-neutral-500">Loading…</div>
            ) : (
              <CodeEditor key={activePath} filePath={activePath} value={content} readOnly={!canEditFile(activePath)} onChange={editOpenFile} />
            )
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-neutral-500">Pick a file from the list to start editing.</div>
          )}
        </div>
      </div>
      {siteFileChanges && fileDialog?.kind === "delete" && (
        <DeleteFileDialog filePath={fileDialog.filePath} onClose={closeFileDialog} onDelete={(filePath) => deleteFile(siteFileChanges, filePath)} />
      )}
      {siteFileChanges && fileDialog?.kind === "rename" && (
        <RenameFileDialog
          filePath={fileDialog.filePath}
          existingPaths={files.map((file) => file.path)}
          onClose={closeFileDialog}
          onMove={(filePath, newPath) => moveFile(siteFileChanges, filePath, newPath)}
        />
      )}
      {siteFileChanges && fileDialog?.kind === "move-to-parent-folder" && (
        <MoveToParentFolderDialog
          filePath={fileDialog.filePath}
          onClose={closeFileDialog}
          onMove={(filePath, newPath) => moveFile(siteFileChanges, filePath, newPath)}
        />
      )}
      {siteFileChanges && fileDialog?.kind === "move-to-subfolder" && (
        <MoveToSubfolderDialog
          filePath={fileDialog.filePath}
          subfolderPaths={subfolderMoveOptions(fileDialog.filePath, files)}
          onClose={closeFileDialog}
          onMove={(filePath, newPath) => moveFile(siteFileChanges, filePath, newPath)}
        />
      )}
    </div>
  );
}

/** The file asked for in the address (`?path=`, as News's Edit links open an article), else the home page, else the first file. */
function initialOpenFilePath(files: readonly EditorFile[], requestedPath: string | null): string | null {
  if (requestedPath && files.some((file) => file.path === requestedPath)) return requestedPath;
  return files.find((file) => file.path === "pages/index.html")?.path ?? files[0]?.path ?? null;
}

/** A file's text as a page of its own, which is what Preview shows where there's no site to draw. */
function fileTextDocument(fileText: string): string {
  return `<!doctype html><meta charset="utf-8"><pre style="margin:0;padding:16px;font:12px ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-wrap:break-word">${escapeHtml(fileText)}</pre>`;
}

interface EditorViewTabProps {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  /** The Files and Stitch tabs fill the left column's width, in capitals, as in hosted. */
  className?: string;
  children: ReactNode;
}

function EditorViewTab({ selected, disabled, onSelect, className, children }: EditorViewTabProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      disabled={disabled}
      className={mergeClassNames(
        "inline-flex h-full items-center gap-1.5 rounded px-2.5 font-medium transition",
        selected ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-800",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      {children}
    </button>
  );
}
