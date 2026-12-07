import { cloudflareAccountApiPath, requestCloudflareApi, type CloudflareAccountCredentials } from "./cloudflare-api-request";

/** A hostname whose domain isn't on the Cloudflare account, so it can't serve a site yet. */
export class SiteHostnameZoneNotFoundError extends Error {
  constructor(siteHostname: string) {
    super(`${siteHostname} isn't on a zone in this Cloudflare account. Add the domain to Cloudflare first.`);
    this.name = "SiteHostnameZoneNotFoundError";
  }
}

/** Hostnames already attached to the site's Worker; none for a site that hasn't been published. */
export async function listPublishedSiteHostnames(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
): Promise<string[]> {
  const attachedDomains = await requestCloudflareApi<{ hostname: string }[]>(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/domains?service=${encodeURIComponent(publishedSiteWorkerName)}`),
    { method: "GET" },
  );
  return attachedDomains.map((attachedDomain) => attachedDomain.hostname);
}

/** Serves the site at a hostname on one of the account's zones; Cloudflare adds the DNS record and certificate. */
export async function attachPublishedSiteDomain(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
  siteHostname: string,
): Promise<void> {
  await requestCloudflareApi(credentials, cloudflareAccountApiPath(credentials, "/workers/domains"), {
    method: "PUT",
    jsonBody: {
      hostname: siteHostname,
      service: publishedSiteWorkerName,
      zone_id: await findZoneIdForHostname(credentials, siteHostname),
      enabled: true,
    },
  });
}

/** Stops serving the site at a hostname; Cloudflare removes the DNS record it added. Nothing happens for a hostname the site doesn't have. */
export async function detachPublishedSiteDomain(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
  siteHostname: string,
): Promise<void> {
  const attachedDomains = await requestCloudflareApi<{ id: string }[]>(
    credentials,
    cloudflareAccountApiPath(
      credentials,
      `/workers/domains?service=${encodeURIComponent(publishedSiteWorkerName)}&hostname=${encodeURIComponent(siteHostname)}`,
    ),
    { method: "GET" },
  );
  for (const attachedDomain of attachedDomains) {
    await requestCloudflareApi(credentials, cloudflareAccountApiPath(credentials, `/workers/domains/${attachedDomain.id}`), {
      method: "DELETE",
    });
  }
}

/** Tries `www.example.co.za`, then `example.co.za`, then `co.za`: the first zone in the account wins. */
export async function findZoneIdForHostname(credentials: CloudflareAccountCredentials, siteHostname: string): Promise<string> {
  const hostnameLabels = siteHostname.toLowerCase().split(".");
  for (let firstLabelIndex = 0; firstLabelIndex <= hostnameLabels.length - 2; firstLabelIndex += 1) {
    const candidateZoneName = hostnameLabels.slice(firstLabelIndex).join(".");
    const matchingZones = await requestCloudflareApi<{ id: string }[]>(
      credentials,
      `/zones?name=${encodeURIComponent(candidateZoneName)}&account.id=${credentials.cloudflareAccountId}`,
      { method: "GET" },
    );
    if (matchingZones[0]) return matchingZones[0].id;
  }
  throw new SiteHostnameZoneNotFoundError(siteHostname);
}
