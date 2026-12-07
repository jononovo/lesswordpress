import { selectOptionsHtml, siteFormHtml } from "./site-form";
import type { SiteModule } from "./site-module";

const GIVING_RANGE_OPTIONS = [
  { value: "unspecified", label: "Prefer not to say" },
  { value: "under-25k", label: "Under $25,000" },
  { value: "25k-100k", label: "$25,000 – $100,000" },
  { value: "100k-500k", label: "$100,000 – $500,000" },
  { value: "500k-plus", label: "$500,000+" },
];

/**
 * Form for prospective funders: organization, name, email, role, giving
 * range, areas of interest and message.
 *
 *   <div data-module="funder-inquiry-form" data-heading="..." data-subheading="..."></div>
 */
export const funderInquiryForm: SiteModule = {
  id: "funder-inquiry-form",
  renderHtml(attrs, context) {
    return siteFormHtml({
      formType: "funder-inquiry",
      context,
      heading: attrs.heading ?? "Funder inquiry",
      subheading:
        attrs.subheading ?? "Share a few details and our team will reach out to discuss giving opportunities.",
      fieldsHtml:
        `<div class="site-form-row">` +
        `<label><span>Organization</span><input name="organization" required maxlength="255"></label>` +
        `<label><span>Your name</span><input name="contactName" required maxlength="120" autocomplete="name"></label>` +
        `</div>` +
        `<div class="site-form-row">` +
        `<label><span>Email</span><input name="email" type="email" required maxlength="255" autocomplete="email"></label>` +
        `<label><span>Role (optional)</span><input name="role" maxlength="120"></label>` +
        `</div>` +
        `<label><span>Giving range</span><select name="amountRange">` +
        selectOptionsHtml(GIVING_RANGE_OPTIONS, "unspecified") +
        `</select></label>` +
        `<label><span>Areas of interest (optional)</span><input name="interests" maxlength="2000"></label>` +
        `<label><span>Message</span><textarea name="message" required rows="5" maxlength="4000"></textarea></label>`,
      submitLabel: "Send inquiry",
    });
  },
};
