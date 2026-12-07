import { escapeHtml } from "../html-writing";
import { selectOptionsHtml, siteFormHtml } from "./site-form";
import type { SiteModule } from "./site-module";

/**
 * Standard contact form: first and last name, email, phone and message.
 * With `data-inquiry-options="A|B|C"`, an inquiry-type dropdown sits
 * between phone and message and is sent as `inquiryType`.
 *
 *   <div data-module="contact-form"
 *        data-heading="Get in touch"
 *        data-subheading="..."
 *        data-inquiry-label="What would you like to inquire about?"
 *        data-inquiry-options="General question|Partnership|Press">
 *   </div>
 */
export const contactForm: SiteModule = {
  id: "contact-form",
  renderHtml(attrs, context) {
    const inquiryLabel = attrs.inquiryLabel ?? "What would you like to inquire about?";
    const inquiryOptions = (attrs.inquiryOptions ?? "")
      .split("|")
      .map((option) => option.trim())
      .filter(Boolean);
    const inquiryField =
      inquiryOptions.length > 0
        ? `<label><span>${escapeHtml(inquiryLabel)}</span><select name="inquiryType" required>` +
          selectOptionsHtml(
            inquiryOptions.map((option) => ({ value: option, label: option })),
            inquiryOptions[0]!,
          ) +
          `</select></label>`
        : "";
    return siteFormHtml({
      formType: "contact",
      context,
      heading: attrs.heading ?? "Contact us",
      subheading: attrs.subheading ?? "We typically respond within two business days.",
      fieldsHtml:
        `<div class="site-form-row">` +
        `<label><span>First name</span><input name="firstName" required maxlength="80" autocomplete="given-name"></label>` +
        `<label><span>Last name</span><input name="lastName" required maxlength="80" autocomplete="family-name"></label>` +
        `</div>` +
        `<div class="site-form-row">` +
        `<label><span>Email</span><input name="email" type="email" required maxlength="255" autocomplete="email"></label>` +
        `<label><span>Phone ${inquiryOptions.length === 0 ? "(optional)" : ""}</span>` +
        `<input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>` +
        `</div>` +
        inquiryField +
        `<label><span>Message</span><textarea name="message" required rows="5" maxlength="4000"></textarea></label>`,
      submitLabel: "Send message",
    });
  },
};
