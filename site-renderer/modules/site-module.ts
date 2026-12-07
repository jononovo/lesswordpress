import type { SiteToRender } from "../site-config";

export interface SiteModuleRenderContext {
  site: SiteToRender;
  /** The page being drawn (`index`, `schools`, `news/<slug>`), or `_header` / `_footer`. */
  pagePath: string;
}

/**
 * A module: a building block a site places on a page, page template,
 * header or footer with a marker:
 *
 *   <div data-module="contact-form" data-heading="Get in touch"></div>
 *
 * The renderer swaps the marker for the module's HTML, drawn from the
 * marker's other `data-*` attributes, named in camel case
 * (`data-inquiry-options` → `attrs.inquiryOptions`). Modules that act in
 * the browser do so through a script in `site-assets/`.
 */
export interface SiteModule {
  /** The marker's `data-module` value. */
  id: string;
  renderHtml(attrs: Record<string, string>, context: SiteModuleRenderContext): string | Promise<string>;
}
