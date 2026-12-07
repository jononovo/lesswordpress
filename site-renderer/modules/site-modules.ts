import { contactForm } from "./contact-form";
import { docsMenu } from "./docs-menu";
import { explainerVideo } from "./explainer-video";
import { funderInquiryForm } from "./funder-inquiry-form";
import { newsList } from "./news-list";
import type { SiteModule } from "./site-module";

/**
 * Every module a site can place, the same set hosted LessWordPress has.
 * To add one: write `modules/<id>.ts` exporting a `SiteModule` and list it
 * here.
 */
const siteModules: SiteModule[] = [contactForm, docsMenu, explainerVideo, funderInquiryForm, newsList];

const siteModulesById = new Map(siteModules.map((siteModule) => [siteModule.id, siteModule]));

export function getSiteModule(id: string): SiteModule | undefined {
  return siteModulesById.get(id);
}
