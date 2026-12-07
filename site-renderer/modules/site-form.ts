import { escapeHtml } from "../html-writing";
import { siteId } from "../site-config";
import type { SiteModuleRenderContext } from "./site-module";

/**
 * A form module's form, as hosted LessWordPress draws it before anyone
 * types: the heading, the module's fields, a hidden `website` honeypot
 * and the submit button. `site-assets/site-forms.js` sends it to
 * `/api/forms/submit` as `{ siteId, formType, pagePath, payload }`, read
 * from the form's `data-site-id`, `data-form-type` and `data-page-path`,
 * and shows the thank-you note or the error that comes back. When the site
 * is published with a Turnstile site key, the form carries it in
 * `data-turnstile-site-key` and the script adds Cloudflare's spam check.
 */
export function siteFormHtml(form: {
  /** The submission's `formType`, which picks the module's fields on the server. */
  formType: string;
  context: SiteModuleRenderContext;
  heading: string;
  subheading: string;
  fieldsHtml: string;
  submitLabel: string;
}): string {
  return (
    `<form class="site-form" novalidate data-form-type="${escapeHtml(form.formType)}"` +
    ` data-site-id="${escapeHtml(siteId(form.context.site))}" data-page-path="${escapeHtml(form.context.pagePath)}"` +
    (form.context.site.turnstileSiteKey
      ? ` data-turnstile-site-key="${escapeHtml(form.context.site.turnstileSiteKey)}">`
      : ">") +
    `<header class="site-form-header"><h3>${escapeHtml(form.heading)}</h3><p>${escapeHtml(form.subheading)}</p></header>` +
    form.fieldsHtml +
    `<input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;width:1px;height:1px" aria-hidden="true">` +
    `<button type="submit">${escapeHtml(form.submitLabel)}</button>` +
    `</form>`
  );
}

/** A `<select>`'s options, with `selectedValue` chosen. */
export function selectOptionsHtml(options: { value: string; label: string }[], selectedValue: string): string {
  return options
    .map(
      ({ value, label }) =>
        `<option value="${escapeHtml(value)}"${value === selectedValue ? " selected" : ""}>${escapeHtml(label)}</option>`,
    )
    .join("");
}
