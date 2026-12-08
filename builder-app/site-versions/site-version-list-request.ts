import { parseResponse } from "hono/client";
import { builderApiClient } from "../builder-api/builder-api-client";

/** The site's versions, newest first, with its live version and its draft, as `GET /api/builder/sites/:siteId/versions` answers them. */
export function requestSiteVersionList(siteId: string) {
  return parseResponse(builderApiClient.sites[":siteId"].versions.$get({ param: { siteId } }));
}
