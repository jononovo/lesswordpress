import { lazy, Suspense } from "react";
import { canDeleteFilePath, canWriteFilePath, hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import { FileEditor } from "../file-editor/FileEditor";
import { useOpenSite } from "../open-site/open-site-context";
import { SiteLockedBanner } from "../open-site/SiteLockedBanner";
import { deleteSiteFile, moveSiteFile, requestSiteFileContent, requestSiteFileList, saveSiteFile } from "./site-file-requests";

// The preview carries the site renderer, so it loads only when Preview opens.
const LiveSitePreview = lazy(() => import("../site-preview/LiveSitePreview").then((previewModule) => ({ default: previewModule.LiveSitePreview })));
// Stitch carries the AI SDK, so it loads only when its tab opens.
const StitchPanel = lazy(() => import("../stitch/StitchPanel").then((stitchModule) => ({ default: stitchModule.StitchPanel })));

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Hosted's Files screen: the site's files in the file editor, as the
 * member's role and the site's lock allow. Saves go where the API puts
 * them, and the site loads again after each change, since the first save
 * after a publish opens its draft.
 */
export function SiteFilesPage() {
  const { site, signedInMember, refreshOpenSite } = useOpenSite();
  const siteLocked = site.lockedAt !== null;
  const { role } = signedInMember;
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {siteLocked && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2">
          <SiteLockedBanner />
        </div>
      )}
      <FileEditor
        // Another site's screen starts afresh, so no file list or unsaved edit carries over to it.
        key={site.id}
        editorKey={`sites/${site.id}`}
        listFiles={() => requestSiteFileList(site.id)}
        readFileText={async (siteFile) => textDecoder.decode(await requestSiteFileContent(siteFile.contentHash))}
        saveFileText={(filePath, fileText) => saveSiteFile(site.id, filePath, textEncoder.encode(fileText))}
        canEditFile={(filePath) => canWriteFilePath(role, filePath)}
        siteLocked={siteLocked}
        siteFileChanges={{
          canCreateFile: (filePath) => canWriteFilePath(role, filePath, { siteLocked }),
          canUploadFiles: hasCapability(role, "files.write"),
          uploadFile: async (filePath, upload) => saveSiteFile(site.id, filePath, new Uint8Array(await upload.arrayBuffer())),
          canMoveOrDeleteFile: (filePath) => canDeleteFilePath(role, filePath, { siteLocked }),
          moveFile: (filePath, newPath) => moveSiteFile(site.id, filePath, newPath),
          deleteFile: (filePath) => deleteSiteFile(site.id, filePath),
        }}
        onFilesChanged={refreshOpenSite}
        renderPreview={({ files, unsavedEdits, openFilePath, onDrawingChange }) => (
          <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-neutral-500">Preparing preview…</div>}>
            <LiveSitePreview
              // Each file opens its own page, as hosted's preview frame starts again for each file.
              key={openFilePath}
              siteId={site.id}
              siteFiles={files}
              unsavedEdits={unsavedEdits}
              openFilePath={openFilePath}
              onDrawingChange={onDrawingChange}
            />
          </Suspense>
        )}
        renderStitchPanel={(stitchFileAccess) => (
          <Suspense fallback={null}>
            <StitchPanel
              conversation={{
                memberEmail: signedInMember.email,
                memberRole: role,
                siteId: site.id,
                siteDisplayName: site.displayName,
                siteLocked,
                versionId: site.draftVersion ?? site.liveVersion,
              }}
              fileAccess={stitchFileAccess}
            />
          </Suspense>
        )}
      />
    </div>
  );
}
