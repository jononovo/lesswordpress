import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { requestOpenSiteRecord } from "../builder-app/open-site/open-site-context";
import { requestPublishedSiteSettings } from "../builder-app/published-sites/published-site-settings-context";
import { importPickedSiteBundle } from "../builder-app/site-zips/picked-site-bundle-uploads";
import { zipSiteVersion } from "../builder-app/site-zips/site-download";
import { printAnswer, type CliCommand } from "./cli-command";

/** The offline viewer draws its pages with the browser's HTML parser, which Node lacks; happy-dom has one. */
async function provideHtmlParser(): Promise<void> {
  if (globalThis.DOMParser) return;
  const { Window } = await import("happy-dom");
  globalThis.DOMParser = new Window().DOMParser as unknown as typeof DOMParser;
}

/** Hosted's `import` and `export` commands: site zips, read and written by the same code as the builder app's. */
export const BUILDER_ZIP_COMMANDS: Record<string, CliCommand> = {
  import: {
    usage: "import <site> --zip <zip file> --name <display name>",
    summary: "Make a new site from a site zip or a download, by the builder's zip rules.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      const { zip: zipFilePath, name: displayName } = cliOptions;
      if (!zipFilePath || !displayName) throw new Error("import needs --zip and --name.");
      const zipFile = new File([await readFile(zipFilePath)], basename(zipFilePath));
      const importedSite = await importPickedSiteBundle({ id: siteId!, displayName, domains: [] }, { kind: "zip", file: zipFile });
      const warningLines = importedSite.warnings.map((warning) => `\n${warning}`).join("");
      printAnswer(cliOptions, importedSite, `Imported ${importedSite.id} with ${importedSite.fileCount} files.${warningLines}`);
    },
  },
  export: {
    usage: "export <site> --out <zip file> [--images] [--general]",
    summary: "Save the site's live version as a zip: its files, with --images its images, with --general the offline viewer.",
    requiredArgumentCount: 1,
    run: async ([siteId], cliOptions) => {
      if (!cliOptions.out) throw new Error("export needs --out <zip file>.");
      if (cliOptions.general) await provideHtmlParser();
      const [site, { turnstileSiteKey }] = await Promise.all([requestOpenSiteRecord(siteId!), requestPublishedSiteSettings()]);
      const siteDownloadChoices = { files: true, images: Boolean(cliOptions.images), general: Boolean(cliOptions.general) };
      const zipBytes = await zipSiteVersion(site.id, site.liveVersion, siteDownloadChoices, turnstileSiteKey ?? undefined);
      await writeFile(cliOptions.out, zipBytes);
      printAnswer(cliOptions, { path: cliOptions.out, version: site.liveVersion, bytes: zipBytes.byteLength }, `Saved ${site.liveVersion} to ${cliOptions.out}.`);
    },
  },
};
