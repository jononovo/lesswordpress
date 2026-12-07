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
 *
 * A form with `data-turnstile-site-key` shows Cloudflare Turnstile's spam
 * check above its button and sends the check's token as `turnstileToken`.
 */
const TURNSTILE_API_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_TOKEN_FIELD_NAME = "cf-turnstile-response";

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

/** @type {Promise<TurnstileApi> | undefined} */
let turnstileApiLoad;

for (const form of document.querySelectorAll("form.site-form[data-form-type]")) {
  if (!(form instanceof HTMLFormElement)) continue;
  const turnstileWidgetId = form.dataset.turnstileSiteKey
    ? showTurnstileSpamCheck(form, form.dataset.turnstileSiteKey)
    : undefined;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendSiteForm(form, turnstileWidgetId);
  });
}

/**
 * @param {HTMLFormElement} form
 * @param {Promise<string> | undefined} turnstileWidgetId
 */
async function sendSiteForm(form, turnstileWidgetId) {
  const button = form.querySelector('button[type="submit"]');
  if (!(button instanceof HTMLButtonElement)) return;
  const buttonLabel = button.textContent;
  form.querySelector(".site-form-error")?.remove();
  button.disabled = true;
  button.textContent = "Sending…";

  const formType = form.dataset.formType ?? "";
  const { [TURNSTILE_TOKEN_FIELD_NAME]: turnstileToken, ...payload } = Object.fromEntries(
    new FormData(form).entries(),
  );
  const response = await fetch("/api/forms/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      siteId: form.dataset.siteId,
      formType,
      pagePath: form.dataset.pagePath,
      payload,
      turnstileToken,
    }),
  });
  if (response.ok) {
    form.replaceWith(thankYouNote(formType));
    return;
  }
  // A Turnstile token works once, so a failed send needs a fresh check.
  if (turnstileWidgetId) (await loadTurnstileApi()).reset(await turnstileWidgetId);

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

/**
 * @typedef {{
 *   render(container: HTMLElement, options: { sitekey: string }): string;
 *   reset(widgetId: string): void;
 * }} TurnstileApi
 */

/**
 * Draws Turnstile's spam check above the form's button.
 * @param {HTMLFormElement} form
 * @param {string} turnstileSiteKey
 * @returns {Promise<string>} the widget's id
 */
async function showTurnstileSpamCheck(form, turnstileSiteKey) {
  const turnstile = await loadTurnstileApi();
  const spamCheckContainer = document.createElement("div");
  form.querySelector('button[type="submit"]')?.before(spamCheckContainer);
  return turnstile.render(spamCheckContainer, { sitekey: turnstileSiteKey });
}

/** @returns {Promise<TurnstileApi>} */
function loadTurnstileApi() {
  turnstileApiLoad ??= new Promise((resolve, reject) => {
    const turnstileScript = document.createElement("script");
    turnstileScript.src = TURNSTILE_API_URL;
    turnstileScript.async = true;
    turnstileScript.onload = () => resolve(Reflect.get(window, "turnstile"));
    turnstileScript.onerror = () => reject(new Error("Cloudflare Turnstile didn't load"));
    document.head.append(turnstileScript);
  });
  return turnstileApiLoad;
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
