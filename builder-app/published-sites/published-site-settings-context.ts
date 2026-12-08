import { parseResponse } from "hono/client";
import { createContext, useContext } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";

/** The install's settings for published sites, as `GET /api/builder/published-site-settings` answers them. */
export function requestPublishedSiteSettings() {
  return parseResponse(builderApiClient["published-site-settings"].$get());
}

type PublishedSiteSettings = Awaited<ReturnType<typeof requestPublishedSiteSettings>>;

export const PublishedSiteSettingsContext = createContext<PublishedSiteSettings | undefined>(undefined);

/** The install's settings for published sites, such as the workers.dev subdomain; undefined until they've loaded. */
export function usePublishedSiteSettings(): PublishedSiteSettings | undefined {
  return useContext(PublishedSiteSettingsContext);
}
