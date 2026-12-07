import { cloudflareAccountApiPath, requestCloudflareApi, type CloudflareAccountCredentials } from "./cloudflare-api-request";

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

/** Tries `www.example.co.za`, then `example.co.za`, then `co.za`: the first zone in the account wins. */
async function findZoneIdForHostname(credentials: CloudflareAccountCredentials, siteHostname: string): Promise<string> {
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
  throw new Error(`${siteHostname} isn't on a zone in this Cloudflare account. Add the domain to Cloudflare first.`);
}
