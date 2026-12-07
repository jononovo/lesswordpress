import { DEFAULT_SITE_TEMPLATE_FILES } from "../../site-templates/default-site-template";
import { hashPublishedSiteAsset } from "../../site-publisher/published-site-assets-upload";
import type { SiteVersionFile } from "../site-versions/site-version-records";

export interface SiteFileWithContent extends SiteVersionFile {
  fileContent: Uint8Array;
}

/**
 * A new site's files from `site-templates/default/`, with the site's id and
 * name written into its config.json, which is where published pages and
 * form posts read them from. The template is a few small text files, so
 * hashing them here stays light.
 */
export async function defaultSiteTemplateFilesForSite(newSite: { id: string; displayName: string }): Promise<SiteFileWithContent[]> {
  const textEncoder = new TextEncoder();
  return Promise.all(
    Object.entries(DEFAULT_SITE_TEMPLATE_FILES).map(async ([filePath, templateFileText]) => {
      const fileContent = textEncoder.encode(filePath === "config.json" ? siteConfigForSite(templateFileText, newSite) : templateFileText);
      return { filePath, contentHash: await hashPublishedSiteAsset(fileContent, filePath), size: fileContent.byteLength, fileContent };
    }),
  );
}

function siteConfigForSite(templateConfigText: string, newSite: { id: string; displayName: string }): string {
  return `${JSON.stringify({ ...JSON.parse(templateConfigText), id: newSite.id, displayName: newSite.displayName }, null, 2)}\n`;
}
