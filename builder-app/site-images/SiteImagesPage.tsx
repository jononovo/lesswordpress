import { parseResponse } from "hono/client";
import { Check, Copy, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Button } from "../builder-ui/Button";
import { Card, CardBody } from "../builder-ui/Card";
import { Notice } from "../builder-ui/Notice";
import { formatByteSize } from "../builder-ui/format-byte-size";
import { useOpenSite } from "../open-site/open-site-context";
import { SiteLockedBanner } from "../open-site/SiteLockedBanner";

/** The images in the version being edited, under its `images/` folder, by their path in it. */
async function requestSiteImageList(siteId: string) {
  return (await parseResponse(builderApiClient.sites[":siteId"].images.$get({ param: { siteId } }))).items;
}

/**
 * Hosted's Images screen: the site's images as cards, with upload, copy
 * the image's address, and delete. Uploads are allowed on a locked site,
 * as the API allows them; deletes aren't.
 */
export function SiteImagesPage() {
  const { site, signedInMember, refreshOpenSite } = useOpenSite();
  const siteLocked = site.lockedAt !== null;
  const imageList = useBuilderApiData(() => requestSiteImageList(site.id), site.id);
  const [imageError, setImageError] = useState<string | null>(null);
  const [copiedImagePath, setCopiedImagePath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const canUploadImages = hasCapability(signedInMember.role, "images.upload", { siteLocked });
  const canDeleteImages = hasCapability(signedInMember.role, "images.delete");

  // A change goes where the member's changes go, maybe opening the draft, so the site loads again too.
  const reloadAfterChange = () => Promise.all([imageList.reload(), refreshOpenSite()]);

  async function uploadImages(uploads: File[]) {
    setImageError(null);
    setUploading(true);
    try {
      for (const upload of uploads) {
        const imageContent = new Uint8Array(await upload.arrayBuffer());
        await parseResponse(
          builderApiClient.sites[":siteId"].images[":imageName{.+}"].$put(
            { param: { siteId: site.id, imageName: upload.name }, header: { "x-content-hash": await hashSiteFileContent(imageContent) } },
            { headers: upload.type ? { "content-type": upload.type } : undefined, init: { body: imageContent } },
          ),
        );
      }
      await reloadAfterChange();
    } catch (uploadFailure) {
      setImageError(builderApiErrorMessage(uploadFailure));
    } finally {
      setUploading(false);
    }
  }

  async function deleteImage(imagePath: string) {
    if (!confirm(`Delete ${imagePath}?`)) return;
    setImageError(null);
    try {
      await parseResponse(builderApiClient.sites[":siteId"].images[":imagePath{.+}"].$delete({ param: { siteId: site.id, imagePath } }));
    } catch (deleteFailure) {
      setImageError(builderApiErrorMessage(deleteFailure));
      return;
    }
    await reloadAfterChange();
  }

  function copyImageAddress(imagePath: string) {
    // The address the site's HTML and CSS use, on every address the site has.
    void navigator.clipboard.writeText(`/images/${imagePath}`).then(() => {
      setCopiedImagePath(imagePath);
      window.setTimeout(() => setCopiedImagePath(null), 1500);
    });
  }

  const images = imageList.data;
  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-6">
      {siteLocked && <SiteLockedBanner />}
      {(imageError ?? imageList.loadError) && <Notice tone="error">{imageError ?? imageList.loadError}</Notice>}
      {canUploadImages && (
        <div className="flex items-center gap-3">
          <label>
            <input
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              onChange={(changeEvent) => {
                const uploads = [...(changeEvent.target.files ?? [])];
                changeEvent.target.value = "";
                if (uploads.length > 0) void uploadImages(uploads);
              }}
            />
            <span className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800">
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading…" : "Upload images"}
            </span>
          </label>
          <p className="text-xs text-neutral-500">PNG, JPG, GIF, WebP, SVG up to 8 MB each.</p>
        </div>
      )}
      {images?.length === 0 && <Notice tone="info">No images uploaded yet.</Notice>}
      {images && images.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {images.map((image) => (
            <li key={image.path}>
              <Card className="overflow-hidden">
                <div className="aspect-square bg-neutral-100">
                  <img
                    src={builderApiClient.sites[":siteId"].files[":filePath{.+}"].$path({ param: { siteId: site.id, filePath: `images/${image.path}` } })}
                    alt={image.path}
                    className="h-full w-full object-contain"
                  />
                </div>
                <CardBody className="space-y-2">
                  <p className="truncate font-mono text-xs">{image.path}</p>
                  <p className="text-xs text-neutral-500">{formatByteSize(image.size)}</p>
                  <div className="flex items-center justify-between gap-2">
                    <Button size="sm" variant="secondary" onClick={() => copyImageAddress(image.path)}>
                      {copiedImagePath === image.path ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedImagePath === image.path ? "Copied" : "Copy URL"}
                    </Button>
                    {canDeleteImages && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void deleteImage(image.path)}
                        disabled={siteLocked}
                        title={siteLocked ? "Site is locked." : undefined}
                        aria-label={`Delete ${image.path}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
