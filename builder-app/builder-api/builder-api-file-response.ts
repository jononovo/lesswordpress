import { parseResponse, type ClientResponse } from "hono/client";

/**
 * A builder API answer that is a file as it is, such as a site file's
 * bytes or a Master File's text, which `parseResponse` would read as text
 * or JSON instead. A refusal throws as `parseResponse` throws it, so
 * screens show it with `builderApiErrorMessage`.
 */
export async function requireBuilderApiFileResponse<FileResponse extends ClientResponse<unknown>>(
  fileRequest: Promise<FileResponse>,
): Promise<FileResponse> {
  const fileResponse = await fileRequest;
  if (!fileResponse.ok) await parseResponse(fileResponse);
  return fileResponse;
}
