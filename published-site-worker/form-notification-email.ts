import type { FormType } from "./form-submission-schemas";

const DEFAULT_FORM_NOTIFICATION_SUBJECT = "[{siteName}] New {formType} submission";

/** Emails the site's notification address about a form submission, as hosted LessWordPress does. */
export async function sendFormNotificationEmail(
  publishedSiteWorkerEnv: PublishedSiteWorkerEnv,
  formType: FormType,
  storedPayload: Record<string, unknown>,
  contactEmail: string | null,
): Promise<void> {
  const { FORM_NOTIFICATION_TO, FORM_NOTIFICATION_FROM } = publishedSiteWorkerEnv;
  if (!FORM_NOTIFICATION_TO || !FORM_NOTIFICATION_FROM) {
    console.info(`No form notification address set for ${publishedSiteWorkerEnv.SITE_ID}, skipping email`);
    return;
  }

  const subject = (publishedSiteWorkerEnv.FORM_NOTIFICATION_SUBJECT || DEFAULT_FORM_NOTIFICATION_SUBJECT)
    .replaceAll("{siteName}", publishedSiteWorkerEnv.SITE_DISPLAY_NAME)
    .replaceAll("{formType}", formType);
  const payloadLines = Object.entries(storedPayload).map(
    ([fieldName, fieldValue]) =>
      `<p><strong>${escapeHtml(fieldName)}</strong>: ${escapeHtml(String(fieldValue))}</p>`,
  );

  await publishedSiteWorkerEnv.FORM_EMAIL.send({
    to: FORM_NOTIFICATION_TO,
    from: FORM_NOTIFICATION_FROM,
    replyTo: contactEmail ?? undefined,
    subject,
    html: [
      `<h2>${escapeHtml(subject)}</h2>`,
      ...payloadLines,
      "<hr/>",
      '<p style="color:#666;font-size:12px">View the full submission in the LessWordPress builder.</p>',
    ].join("\n"),
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
