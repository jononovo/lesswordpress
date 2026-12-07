import type { ReactNode } from "react";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { PublishedSiteSettingsContext, requestPublishedSiteSettings } from "./published-site-settings-context";

/**
 * Loads the install's settings for published sites once, for every screen.
 * Screens don't wait for them: until they've loaded, a site's workers.dev
 * address just isn't shown yet.
 */
export function PublishedSiteSettingsProvider({ children }: { children: ReactNode }) {
  const publishedSiteSettings = useBuilderApiData(requestPublishedSiteSettings, "published-site-settings");
  return <PublishedSiteSettingsContext value={publishedSiteSettings.data}>{children}</PublishedSiteSettingsContext>;
}
