import { parseResponse } from "hono/client";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { builderApiClient } from "../builder-api/builder-api-client";

/** Uploads an image into the site's `images/` folder, which a locked site still allows: the Images screen and the CLI. */
export async function uploadSiteImage(siteId: string, imageName: string, imageContent: Uint8Array<ArrayBuffer>, contentType?: string): Promise<void> {
  await parseResponse(
    builderApiClient.sites[":siteId"].images[":imageName{.+}"].$put(
      { param: { siteId, imageName }, header: { "x-content-hash": await hashSiteFileContent(imageContent) } },
      { headers: contentType ? { "content-type": contentType } : undefined, init: { body: imageContent } },
    ),
  );
}
