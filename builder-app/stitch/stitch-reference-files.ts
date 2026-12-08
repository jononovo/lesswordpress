import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import siteSkill from "../../skills/SITE.md?raw";

const DOCS_PAGES = import.meta.glob<string>("../../docs/pages/**/*.md", { query: "?raw", import: "default", eager: true });

/**
 * Files Stitch can read but not change, by the paths its prompt names: the
 * stylesheets and scripts every site loads, the site skill, and the docs
 * pages the skill points to.
 */
export const STITCH_REFERENCE_FILES: Readonly<Record<string, string>> = {
  ...SHARED_SITE_ASSET_FILES,
  "skills/SITE.md": siteSkill,
  ...Object.fromEntries(Object.entries(DOCS_PAGES).map(([importPath, docsPage]) => [importPath.replace("../../", ""), docsPage])),
};
