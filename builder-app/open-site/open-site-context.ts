import { parseResponse } from "hono/client";
import { createContext, useContext } from "react";
import type { SignedInMember } from "../../builder-worker/builder-worker-context";
import { builderApiClient } from "../builder-api/builder-api-client";

/** The open site's record, as `GET /api/builder/sites/:siteId` answers it. */
export function requestOpenSiteRecord(siteId: string) {
  return parseResponse(builderApiClient.sites[":siteId"].$get({ param: { siteId } }));
}

interface OpenSite {
  site: Awaited<ReturnType<typeof requestOpenSiteRecord>>;
  signedInMember: SignedInMember;
  /** Loads the site's record again, after a change to it such as a domain. */
  refreshOpenSite: () => Promise<void>;
}

export const OpenSiteContext = createContext<OpenSite | null>(null);

/** The open site and the signed-in member, for any screen inside `OpenSiteLayout`. */
export function useOpenSite(): OpenSite {
  const openSite = useContext(OpenSiteContext);
  if (!openSite) throw new Error("useOpenSite is only for screens inside OpenSiteLayout");
  return openSite;
}
