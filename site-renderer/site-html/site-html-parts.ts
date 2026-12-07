import type { SiteToRender } from "../site-config";

/**
 * Site-authored HTML parts that pages use by name:
 *
 *   page-templates/<name>.html  a layout a page names (`page-template.ts`)
 *   sections/<name>.html        a section a page places with
 *                               `<div data-section="<name>">` (`render-site-html.ts`)
 */
export const PAGE_TEMPLATES_FOLDER = "page-templates";
export const SITE_SECTIONS_FOLDER = "sections";

const PART_NAME = /^[a-z0-9-]+$/;

/**
 * `<folder>/<name>.html` from the site, or null when there is no such file
 * or the name isn't lowercase letters, digits and hyphens.
 */
export async function readSiteHtmlPart(
  site: SiteToRender,
  folder: typeof PAGE_TEMPLATES_FOLDER | typeof SITE_SECTIONS_FOLDER,
  name: string,
): Promise<string | null> {
  if (!PART_NAME.test(name)) return null;
  return site.folder.readTextFile(`${folder}/${name}.html`);
}
