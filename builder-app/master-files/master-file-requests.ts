import { parseResponse } from "hono/client";
import { builderApiClient } from "../builder-api/builder-api-client";
import { requireBuilderApiFileResponse } from "../builder-api/builder-api-file-response";

/** The files every site shares: LessWordPress's shared stylesheets and scripts, and the email settings. */
export async function requestMasterFileList() {
  return (await parseResponse(builderApiClient["master-files"].$get())).items;
}

/** A Master File's text, read by its path. */
export async function readMasterFileText(filePath: string): Promise<string> {
  const fileResponse = await requireBuilderApiFileResponse(builderApiClient["master-files"][":filePath{.+}"].$get({ param: { filePath } }));
  return fileResponse.text();
}

/** Saves a Master File; only the email settings take a save, and the API refuses settings that aren't valid. */
export async function saveMasterFile(filePath: string, fileText: string): Promise<void> {
  await parseResponse(builderApiClient["master-files"][":filePath{.+}"].$put({ param: { filePath }, json: { content: fileText } }));
}
