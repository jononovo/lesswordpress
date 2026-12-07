/**
 * Form modules are drawn as hosted LessWordPress draws them before anyone
 * types, and carry what `site-assets/site-forms.js` sends with them.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { openSiteToRender } from "../site-config";
import { contactForm } from "./contact-form";
import { funderInquiryForm } from "./funder-inquiry-form";

const siteContext = async (pagePath: string) => ({
  site: await openSiteToRender(createInMemorySiteFolder({ "config.json": JSON.stringify({ id: "codejika" }) })),
  pagePath,
});

describe("form modules", () => {
  it("carry the site, form type and page the submission is sent with", async () => {
    expect(await contactForm.renderHtml({}, await siteContext("schools"))).toMatch(
      /^<form class="site-form" novalidate data-form-type="contact" data-site-id="codejika" data-page-path="schools">/,
    );
    expect(await funderInquiryForm.renderHtml({}, await siteContext("_footer"))).toMatch(
      /^<form class="site-form" novalidate data-form-type="funder-inquiry" data-site-id="codejika" data-page-path="_footer">/,
    );
  });

  it("draw the contact form's heading, optional phone and inquiry dropdown from the marker", async () => {
    const plain = await contactForm.renderHtml({}, await siteContext("contact"));
    expect(plain).toContain('<header class="site-form-header"><h3>Contact us</h3><p>We typically respond within two business days.</p></header>');
    expect(plain).toContain("<span>Phone (optional)</span>");
    expect(plain).not.toContain("<select");

    const withOptions = await contactForm.renderHtml(
      { heading: "Sign up", inquiryLabel: "Topic", inquiryOptions: "Clubs | Events|" },
      await siteContext("contact"),
    );
    expect(withOptions).toContain("<h3>Sign up</h3>");
    expect(withOptions).toContain("<span>Phone </span>");
    expect(withOptions).toContain(
      '<label><span>Topic</span><select name="inquiryType" required><option value="Clubs" selected>Clubs</option><option value="Events">Events</option></select></label>',
    );
    expect(withOptions).toMatch(/<input type="text" name="website" tabindex="-1" autocomplete="off" style="[^"]+" aria-hidden="true"><button type="submit">Send message<\/button><\/form>$/);
  });

  it("carry the Turnstile site key when the site is published with one", async () => {
    const site = await openSiteToRender(
      createInMemorySiteFolder({ "config.json": JSON.stringify({ id: "codejika" }) }),
      "0x4AAAAAAA-test-site-key",
    );
    expect(await contactForm.renderHtml({}, { site, pagePath: "contact" })).toMatch(
      /^<form [^>]* data-page-path="contact" data-turnstile-site-key="0x4AAAAAAA-test-site-key">/,
    );
    expect(await contactForm.renderHtml({}, await siteContext("contact"))).not.toContain("data-turnstile-site-key");
  });

  it("start the funder form's giving range at 'Prefer not to say'", async () => {
    expect(await funderInquiryForm.renderHtml({}, await siteContext("give"))).toContain(
      '<select name="amountRange"><option value="unspecified" selected>Prefer not to say</option>',
    );
  });
});
