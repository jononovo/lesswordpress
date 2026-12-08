import { parseResponse } from "hono/client";
import { Download, History, RotateCcw, Upload } from "lucide-react";
import { useState } from "react";
import { hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import type { SiteDownloadChoices } from "../../site-zips/site-download-zip";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Button } from "../builder-ui/Button";
import { mergeClassNames } from "../builder-ui/class-names";
import { Card, CardBody, CardHeader } from "../builder-ui/Card";
import { Notice } from "../builder-ui/Notice";
import { useOpenSite } from "../open-site/open-site-context";
import { SiteLockedBanner } from "../open-site/SiteLockedBanner";
import { usePublishedSiteSettings } from "../published-sites/published-site-settings-context";
import { DownloadOptionsDialog } from "./DownloadOptionsDialog";
import { requestSiteVersionList } from "./site-version-list-request";

/**
 * Hosted's Versions screen (its page and VersionsClient): Save backup,
 * Download zip, Upload zip, and every version of the site, newest first,
 * with the live version and the draft marked and Restore for the others.
 * Restore and Upload zip make a version live, then put the site online,
 * which the online bar shows. Download zip is for every role, as in
 * hosted; Save backup, Upload zip and Restore show as the member's role
 * and the site's lock allow, as the API does.
 */
export function SiteVersionsPage() {
  const { site, signedInMember, refreshOpenSite, putOnline } = useOpenSite();
  const siteLocked = site.lockedAt !== null;
  // A restore, a publish or a discard changes the live version or the draft, and the list loads again.
  const versionList = useBuilderApiData(() => requestSiteVersionList(site.id), `${site.id}/${site.liveVersion}/${site.draftVersion}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const canSaveBackup = hasCapability(signedInMember.role, "version.bump", { siteLocked });
  const canRestore = hasCapability(signedInMember.role, "version.restore", { siteLocked });
  const canUploadZip = hasCapability(signedInMember.role, "site.manage", { siteLocked });
  const turnstileSiteKey = usePublishedSiteSettings()?.turnstileSiteKey ?? undefined;
  const [downloadOptionsOpen, setDownloadOptionsOpen] = useState(false);

  async function changeVersions(busyLabel: string, versionChange: () => Promise<void>) {
    setError(null);
    setInfo(null);
    setBusy(busyLabel);
    try {
      await versionChange();
    } catch (versionChangeFailure) {
      setError(builderApiErrorMessage(versionChangeFailure));
    } finally {
      setBusy(null);
    }
  }

  async function saveBackup() {
    await changeVersions("backup", async () => {
      const { version } = await parseResponse(builderApiClient.sites[":siteId"].versions.$post({ param: { siteId: site.id }, json: { action: "backup" } }));
      setInfo(`Saved backup as ${version}.`);
      await versionList.reload();
    });
  }

  async function restoreVersion(versionId: string) {
    const restoreQuestion =
      `Restore ${versionId}? The live site will switch to this version.` + (site.draftVersion ? " Unpublished changes (the draft) are thrown away." : "");
    if (!confirm(restoreQuestion)) return;
    await changeVersions(`restore:${versionId}`, async () => {
      await parseResponse(builderApiClient.sites[":siteId"].versions[":versionId"].restore.$post({ param: { siteId: site.id, versionId } }));
      setInfo(`Restored ${versionId}.`);
      if (hasCapability(signedInMember.role, "version.publish")) void putOnline.start();
      await refreshOpenSite();
    });
  }

  async function downloadZip(siteDownloadChoices: SiteDownloadChoices) {
    // Building the zip carries the site renderer, the preview's drawing and fflate, so they load only when a zip is downloaded.
    const { downloadLiveSiteZip } = await import("../site-zips/site-download");
    await downloadLiveSiteZip(site, siteDownloadChoices, turnstileSiteKey);
  }

  async function uploadZip(zipFile: File) {
    if (site.draftVersion && !confirm("The upload goes live straight away. Unpublished changes (the draft) are thrown away.")) return;
    await changeVersions("upload", async () => {
      // Reading and uploading carries the site zip rules and fflate, so they load only when a zip is uploaded.
      const { uploadSiteZip } = await import("../site-zips/picked-site-bundle-uploads");
      const { version } = await uploadSiteZip(site.id, zipFile);
      setInfo(`Uploaded as ${version} and made live.`);
      if (hasCapability(signedInMember.role, "version.publish")) void putOnline.start();
      await refreshOpenSite();
    });
  }

  const uploadZipDisabled = busy === "upload" || putOnline.running;
  const siteVersions = versionList.data;
  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-6">
      {siteLocked && <SiteLockedBanner />}
      {(error ?? versionList.loadError) && <Notice tone="error">{error ?? versionList.loadError}</Notice>}
      {info && <Notice tone="success">{info}</Notice>}
      <div className="flex flex-wrap gap-2">
        {canSaveBackup && (
          <Button onClick={() => void saveBackup()} disabled={busy === "backup"}>
            <History className="h-4 w-4" />
            {busy === "backup" ? "Saving…" : "Save backup"}
          </Button>
        )}
        <Button variant="secondary" onClick={() => setDownloadOptionsOpen(true)}>
          <Download className="h-4 w-4" /> Download zip
        </Button>
        {canUploadZip && (
          <label className="inline-flex">
            <input
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              disabled={uploadZipDisabled}
              onChange={(changeEvent) => {
                const zipFile = changeEvent.target.files?.[0];
                changeEvent.target.value = "";
                if (zipFile) void uploadZip(zipFile);
              }}
            />
            <span
              className={mergeClassNames(
                "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900",
                uploadZipDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-neutral-100",
              )}
            >
              <Upload className="h-4 w-4" />
              {busy === "upload" ? "Uploading…" : "Upload zip"}
            </span>
          </label>
        )}
      </div>
      {downloadOptionsOpen && <DownloadOptionsDialog onClose={() => setDownloadOptionsOpen(false)} onDownload={downloadZip} />}
      {siteVersions && (
        <Card>
          <CardHeader>
            <p className="text-sm font-semibold">All versions</p>
            <p className="text-xs text-neutral-500">
              {siteVersions.versions.length} version{siteVersions.versions.length === 1 ? "" : "s"} · most recent first
            </p>
          </CardHeader>
          <CardBody className="p-0">
            <ul className="divide-y divide-neutral-200">
              {siteVersions.versions.map(({ id: versionId }) => {
                const isLive = versionId === siteVersions.liveVersion;
                const isDraft = versionId === siteVersions.draftVersion;
                return (
                  <li key={versionId} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm">{versionId}</p>
                      {isLive && <p className="text-xs font-medium text-emerald-700">Live</p>}
                      {isDraft && <p className="text-xs font-medium text-amber-700">Draft: unpublished changes</p>}
                    </div>
                    {canRestore && (
                      <Button
                        size="sm"
                        variant={isLive || isDraft ? "ghost" : "secondary"}
                        onClick={() => void restoreVersion(versionId)}
                        disabled={isLive || isDraft || busy === `restore:${versionId}` || putOnline.running}
                      >
                        <RotateCcw className="h-4 w-4" />
                        {isLive ? "Live" : isDraft ? "Draft" : "Restore"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
