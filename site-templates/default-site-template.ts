const DEFAULT_SITE_TEMPLATE_FOLDER = "./default/";

const defaultSiteTemplateFilesByImportPath = import.meta.glob<string>("./default/**/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

/**
 * The files of `site-templates/default/`, the site "Add new site" starts
 * from, by their path in the site folder (`pages/index.html`). Read at
 * build time, so they ship with the code. Every template file is text.
 */
export const DEFAULT_SITE_TEMPLATE_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(defaultSiteTemplateFilesByImportPath).map(([importPath, templateFileText]) => [
    importPath.slice(DEFAULT_SITE_TEMPLATE_FOLDER.length),
    templateFileText,
  ]),
);
