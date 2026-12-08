import { parseResponse } from "hono/client";
import { builderApiClient } from "../builder-app/builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-app/builder-api/builder-api-error-message";
import { requestOpenSiteRecord } from "../builder-app/open-site/open-site-context";
import { putSiteOnline } from "../builder-app/published-sites/published-site-version-upload";
import { requestSiteVersionList } from "../builder-app/site-versions/site-version-list-request";
import { requestSiteList } from "../builder-app/sites/site-list-request";
import { hasCapability } from "../builder-worker/role-permissions/role-capability-checks";
import { printAnswer, type CliCommand } from "./cli-command";

/**
 * After a version goes live, the site goes online as the builder app puts
 * it: for members who can publish. A failure is told, not thrown, since the
 * version is live already.
 */
async function putOnlineIfAllowed(siteId: string): Promise<string> {
  const signedInMember = await parseResponse(builderApiClient.me.$get());
  if (!hasCapability(signedInMember.role, "version.publish")) return "It goes online when someone who can publish puts it online.";
  try {
    await putSiteOnline(siteId);
    return "The site is online.";
  } catch (putOnlineFailure) {
    process.exitCode = 1;
    return `Putting it online failed: ${builderApiErrorMessage(putOnlineFailure)} Put it online from the builder's online bar.`;
  }
}

/** Hosted's `whoami`, `sites` and `versions` commands, against the builder's API. */
export const BUILDER_SITE_COMMANDS: Record<string, CliCommand> = {
  whoami: {
    usage: "whoami [--site <site>]",
    summary: "Show who the CLI acts as, and with --site that site's versions and lock.",
    requiredArgumentCount: 0,
    run: async (_commandArguments, cliOptions) => {
      const signedInMember = await parseResponse(builderApiClient.me.$get());
      const site = cliOptions.site ? await requestOpenSiteRecord(cliOptions.site) : null;
      const siteLines = site
        ? `\nSite: ${site.id}\nLive version: ${site.liveVersion}\nDraft: ${site.draftVersion ?? "none"}\nLocked: ${site.lockedAt ? "yes" : "no"}`
        : "";
      printAnswer(cliOptions, { ...signedInMember, site }, `Signed in as ${signedInMember.email} (${signedInMember.role})${siteLines}`);
    },
  },
  "sites list": {
    usage: "sites list",
    summary: "List the sites.",
    requiredArgumentCount: 0,
    run: async (_commandArguments, cliOptions) => {
      const sites = await requestSiteList();
      printAnswer(cliOptions, sites, sites.map((site) => `${site.id}  ${site.displayName}${site.draftVersion ? "  (draft)" : ""}`).join("\n"));
    },
  },
  "sites get": {
    usage: "sites get <site>",
    summary: "Show a site's details.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      const site = await requestOpenSiteRecord(siteId!);
      printAnswer(cliOptions, site, JSON.stringify(site, null, 2));
    },
  },
  "sites create": {
    usage: "sites create <site> [--name <display name>]",
    summary: "Make a site from the default template.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      const createdSite = await parseResponse(builderApiClient.sites.$post({ json: { id: siteId!, displayName: cliOptions.name ?? siteId!, domains: [] } }));
      printAnswer(cliOptions, createdSite, `Created ${siteId}.`);
    },
  },
  "versions list": {
    usage: "versions list <site>",
    summary: "List a site's versions, newest first; * marks the live one.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      const siteVersions = await requestSiteVersionList(siteId!);
      const versionLines = siteVersions.versions.map(
        ({ id: versionId }) =>
          `${versionId === siteVersions.liveVersion ? "*" : " "} ${versionId}${versionId === siteVersions.draftVersion ? "  (draft: unpublished changes)" : ""}`,
      );
      printAnswer(cliOptions, siteVersions, versionLines.join("\n"));
    },
  },
  "versions backup": {
    usage: "versions backup <site>",
    summary: "Save a copy of the live version as a new version.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      const backup = await parseResponse(builderApiClient.sites[":siteId"].versions.$post({ param: { siteId: siteId! }, json: { action: "backup" } }));
      printAnswer(cliOptions, backup, `Saved backup as ${backup.version}.`);
    },
  },
  "versions restore": {
    usage: "versions restore <site> <version>",
    summary: "Make a version live again; the draft is thrown away.",
    requiredArgumentCount: 2,
    run: async ([siteId, versionId], cliOptions) => {
      await parseResponse(builderApiClient.sites[":siteId"].versions[":versionId"].restore.$post({ param: { siteId: siteId!, versionId: versionId! } }));
      const onlineNote = await putOnlineIfAllowed(siteId!);
      printAnswer(cliOptions, { restored: versionId }, `Restored ${versionId}. ${onlineNote}`);
    },
  },
  "versions publish": {
    usage: "versions publish <site>",
    summary: "Make the draft live and put the site online.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      const publication = await parseResponse(builderApiClient.sites[":siteId"].publish.$post({ param: { siteId: siteId! } }));
      const onlineNote = await putOnlineIfAllowed(siteId!);
      printAnswer(cliOptions, publication, `Published. ${onlineNote}`);
    },
  },
  "versions discard": {
    usage: "versions discard <site>",
    summary: "Throw the draft away; the live site doesn't change.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      await parseResponse(builderApiClient.sites[":siteId"].draft.$delete({ param: { siteId: siteId! } }));
      printAnswer(cliOptions, { discarded: true }, "Discarded the draft.");
    },
  },
};
