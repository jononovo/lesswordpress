import { EMAIL_SETTINGS_PATH } from "../../builder-worker/master-files/email-settings-path";
import { canOpenMasterFiles } from "../../builder-worker/role-permissions/role-capability-checks";
import { PageNotFound } from "../app-shell/PageNotFound";
import { FileEditor } from "../file-editor/FileEditor";
import { useSignedInMember } from "../member-sign-in/signed-in-member-context";
import { readMasterFileText, requestMasterFileList, saveMasterFile } from "./master-file-requests";

/**
 * Hosted's Master Files, for admins (anyone else finds no page here): the
 * files every site shares, in the same file editor as a site's files. The
 * shared stylesheets and scripts come with LessWordPress's code, so they
 * open read-only; the email settings are the one file admins save.
 */
export function MasterFilesPage() {
  const { signedInMember } = useSignedInMember();
  if (!canOpenMasterFiles(signedInMember.role)) return <PageNotFound />;
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <FileEditor
        editorKey="master-files"
        listFiles={requestMasterFileList}
        readFileText={(masterFile) => readMasterFileText(masterFile.path)}
        saveFileText={saveMasterFile}
        canEditFile={(filePath) => filePath === EMAIL_SETTINGS_PATH}
      />
    </div>
  );
}
