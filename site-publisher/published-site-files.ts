import { publishedSiteAssetInMemory, type PublishedSiteAsset } from "./published-site-assets-upload";
import { createPublishedSiteSitemap } from "./published-site-sitemap";

/** A built site's files ready for Cloudflare: the files to upload, and the redirects, which go with the Worker version. */
export interface PreparedPublishedSiteFiles {
  publishedSiteAssets: PublishedSiteAsset[];
  /** Contents of the site's `_redirects` file, which Cloudflare takes as a setting, not a file. */
  redirectsFileContent: string | undefined;
}

/**
 * A built site's files as Cloudflare takes them, for the CLI and the
 * builder app alike: `_redirects` apart, since it is a setting rather than
 * a file, and a sitemap for the site's domain.
 *
 * `builtSiteFiles` are the files at hand (path in the site, no leading
 * slash → content), hashed in memory: every file for the CLI, the rendered
 * ones for the builder app. `publicSiteAssets` are the builder app's images
 * and downloads, known by their content hash from the version's file list
 * and read only if Cloudflare asks for them.
 */
export async function preparePublishedSiteFiles(
  builtSiteFiles: Map<string, string | Uint8Array>,
  publicSiteAssets: PublishedSiteAsset[],
  primarySiteHostname: string | undefined,
): Promise<PreparedPublishedSiteFiles> {
  const siteFilesAtHand = new Map(builtSiteFiles);
  const redirectsFile = siteFilesAtHand.get("_redirects");
  siteFilesAtHand.delete("_redirects");
  if (primarySiteHostname && !siteFilesAtHand.has("sitemap.xml")) {
    const sitePaths = [...siteFilesAtHand.keys(), ...publicSiteAssets.map((publicSiteAsset) => publicSiteAsset.sitePath.slice(1))];
    siteFilesAtHand.set("sitemap.xml", createPublishedSiteSitemap(`https://${primarySiteHostname}`, sitePaths));
  }
  const textEncoder = new TextEncoder();
  const assetsAtHand = await Promise.all(
    [...siteFilesAtHand].map(([sitePath, fileContent]) =>
      publishedSiteAssetInMemory(`/${sitePath}`, typeof fileContent === "string" ? textEncoder.encode(fileContent) : fileContent),
    ),
  );
  return {
    publishedSiteAssets: [...assetsAtHand, ...publicSiteAssets],
    redirectsFileContent: typeof redirectsFile === "string" ? redirectsFile : undefined,
  };
}
