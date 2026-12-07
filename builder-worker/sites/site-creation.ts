import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { siteDomainsTable } from "../../database/site-domains-table";
import type { SiteVersionKind } from "../../database/site-versions-table";
import { sitesTable } from "../../database/sites-table";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { requireHostnamesFree } from "../site-domains/site-hostnames";
import { storeSiteFileContent } from "../site-files/site-file-contents";
import { uploadedSiteFilesWarnings } from "../site-files/uploaded-site-files";
import { createSiteVersionStatements, makeSiteVersionId, type SiteVersionFile } from "../site-versions/site-version-records";
import { findBuilderSite } from "./site-records";
import { defaultSiteTemplateFilesForSite } from "./site-template";

export interface NewSite {
  id: string;
  displayName: string;
  /** Hostnames to serve it at; they are attached to its Worker at its first publish. */
  domains: string[];
}

/** "Add new site → From template": the site starts as `site-templates/default/`, whose contents go into R2 the first time. */
export async function createSiteFromTemplate(builderWorkerEnv: BuilderWorkerEnv, newSite: NewSite, createdBy: string) {
  const database = drizzle(builderWorkerEnv.DB);
  await requireNewSiteFree(database, newSite);
  const templateFiles = await defaultSiteTemplateFilesForSite(newSite);
  await Promise.all(
    templateFiles.map((templateFile) => storeSiteFileContent(builderWorkerEnv.SITE_FILES, templateFile.contentHash, templateFile.fileContent)),
  );
  const siteFiles = templateFiles.map(({ filePath, contentHash, size }) => ({ filePath, contentHash, size }));
  await insertNewSite(database, { newSite, versionKind: "template", siteFiles, createdBy, warnings: [] });
  return { id: newSite.id, fileCount: siteFiles.length };
}

/** "Add new site → Import": files the browser unzipped and already uploaded. A site without a home page is made all the same, with a warning. */
export async function createSiteFromUploadedFiles(
  database: DrizzleD1Database,
  newSite: NewSite,
  uploadedSiteFiles: SiteVersionFile[],
  createdBy: string,
) {
  await requireNewSiteFree(database, newSite);
  const warnings = uploadedSiteFilesWarnings(uploadedSiteFiles);
  await insertNewSite(database, { newSite, versionKind: "import", siteFiles: uploadedSiteFiles, createdBy, warnings });
  return { id: newSite.id, fileCount: uploadedSiteFiles.length, warnings };
}

async function requireNewSiteFree(database: DrizzleD1Database, newSite: NewSite): Promise<void> {
  if (await findBuilderSite(database, newSite.id)) {
    refuseBuilderRequest(409, { error: `A site with id "${newSite.id}" already exists.` });
  }
  await requireHostnamesFree(database, newSite.domains);
}

/** The site, its first version (live), its domains and the audit row, in one batch. */
async function insertNewSite(
  database: DrizzleD1Database,
  siteCreation: { newSite: NewSite; versionKind: SiteVersionKind; siteFiles: SiteVersionFile[]; createdBy: string; warnings: string[] },
): Promise<void> {
  const { newSite, versionKind, siteFiles, createdBy, warnings } = siteCreation;
  const versionId = makeSiteVersionId();
  try {
    await database.batch([
      database.insert(sitesTable).values({ id: newSite.id, displayName: newSite.displayName, liveVersion: versionId }),
      ...createSiteVersionStatements(database, { siteId: newSite.id, versionId, kind: versionKind, createdBy, files: siteFiles }),
      ...newSite.domains.map((hostname) => database.insert(siteDomainsTable).values({ hostname, siteId: newSite.id })),
      auditLogEntryStatement(database, {
        actorEmail: createdBy,
        action: "site.create",
        siteId: newSite.id,
        target: null,
        metadata: {
          source: versionKind,
          fileCount: siteFiles.length,
          displayName: newSite.displayName,
          domains: newSite.domains,
          ...(warnings.length > 0 ? { warnings } : {}),
        },
      }),
    ]);
  } catch (insertError) {
    // Another request may have taken the id or a hostname meanwhile: answer as if it had come first.
    await requireNewSiteFree(database, newSite);
    throw insertError;
  }
}
