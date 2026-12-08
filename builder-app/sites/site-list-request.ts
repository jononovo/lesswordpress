import { parseResponse } from "hono/client";
import { builderApiClient } from "../builder-api/builder-api-client";

/** Every site, as `GET /api/builder/sites` lists them; the same route, given `?check=<id>`, answers whether an id is free instead. */
export async function requestSiteList() {
  const siteList = await parseResponse(builderApiClient.sites.$get({ query: {} }));
  if (!("items" in siteList)) throw new Error("GET /api/builder/sites answered without its sites.");
  return siteList.items;
}
