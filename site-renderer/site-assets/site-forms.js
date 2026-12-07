/*
 * Form modules (`contact-form`, `funder-inquiry-form`). A form sends its
 * fields to `/api/forms/submit` as
 *
 *   { siteId, formType, pagePath, payload: { <field name>: <value>, … } }
 *
 * with the first three from its `data-site-id`, `data-form-type` and
 * `data-page-path`. While it sends, the button reads "Sending…". Then the
 * form gives way to a thank-you note, or shows the error the server
 * returned above the button.
 */
const THANK_YOU_NOTES = {
  contact: {
    heading: "Thank you",
    text: "Your message has been received. We'll be in touch soon.",
  },
  "funder-inquiry": {
    heading: "Thank you for reaching out",
    text: "A team member will follow up with you within five business days.",
  },
};

for (const form of document.querySelectorAll("form.site-form[data-form-type]")) {
  if (!(form instanceof HTMLFormElement)) continue;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendSiteForm(form);
  });
}

/** @param {HTMLFormElement} form */
async function sendSiteForm(form) {
  const button = form.querySelector('button[type="submit"]');
  if (!(button instanceof HTMLButtonElement)) return;
  const buttonLabel = button.textContent;
  form.querySelector(".site-form-error")?.remove();
  button.disabled = true;
  button.textContent = "Sending…";

  const formType = form.dataset.formType ?? "";
  const response = await fetch("/api/forms/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      siteId: form.dataset.siteId,
      formType,
      pagePath: form.dataset.pagePath,
      payload: Object.fromEntries(new FormData(form).entries()),
    }),
  });
  if (response.ok) {
    form.replaceWith(thankYouNote(formType));
    return;
  }

  const body = await response.json().catch(() => ({}));
  const message = body.error ?? "Something went wrong. Please try again.";
  if (message) {
    const error = document.createElement("p");
    error.className = "site-form-error";
    error.textContent = String(message);
    button.before(error);
  }
  button.disabled = false;
  button.textContent = buttonLabel;
}

/** @param {string} formType */
function thankYouNote(formType) {
  const note = THANK_YOU_NOTES[/** @type {keyof typeof THANK_YOU_NOTES} */ (formType)];
  const success = document.createElement("div");
  success.className = "site-form-success";
  const heading = document.createElement("h3");
  heading.textContent = note?.heading ?? "";
  const text = document.createElement("p");
  text.textContent = note?.text ?? "";
  success.append(heading, text);
  return success;
}
