import { z } from "zod";

/**
 * Who gets an email for each form submission, from which address and with
 * what subject: hosted LessWordPress's `email-config.json` without the
 * SendGrid fields, since published sites send through Cloudflare. Kept in
 * R2 and edited in Master Files.
 */
export const EMAIL_SETTINGS_PATH = "_platform/email-config.json";

export const emailSettingsSchema = z.object({
  /** Sender; blank means the fallback. It must be on a domain with Cloudflare Email Sending. */
  fromEmail: z.string().trim().optional(),
  fallbackFromEmail: z.string().trim().min(1).optional(),
  recipients: z.object({
    default: z.email().optional(),
    /** Site id → the one address that site's submissions go to, instead of the default. */
    bySite: z.record(z.string(), z.email()).default({}),
  }),
  /** Subject templates; `{siteName}` and `{formType}` are filled in. */
  subjects: z
    .object({
      default: z.string().trim().min(1).optional(),
      bySite: z.record(z.string(), z.string().trim().min(1)).default({}),
    })
    .optional(),
});

export type EmailSettings = z.infer<typeof emailSettingsSchema>;

/** What the settings start as: nobody gets emails until an admin adds an address. */
const INITIAL_EMAIL_SETTINGS: EmailSettings = { recipients: { bySite: {} } };

/** The settings, created empty on first read as hosted LessWordPress does. Invalid stored JSON throws rather than being replaced. */
export async function loadEmailSettings(siteFiles: R2Bucket): Promise<EmailSettings> {
  const storedSettings = await siteFiles.get(EMAIL_SETTINGS_PATH);
  if (!storedSettings) {
    await saveEmailSettings(siteFiles, INITIAL_EMAIL_SETTINGS);
    return INITIAL_EMAIL_SETTINGS;
  }
  return emailSettingsSchema.parse(JSON.parse(await storedSettings.text()));
}

export async function saveEmailSettings(siteFiles: R2Bucket, emailSettings: EmailSettings): Promise<void> {
  await siteFiles.put(EMAIL_SETTINGS_PATH, formatEmailSettings(emailSettings));
}

export function formatEmailSettings(emailSettings: EmailSettings): string {
  return JSON.stringify(emailSettings, null, 2);
}

/**
 * What a site's published Worker is told about form emails, resolved as
 * hosted LessWordPress resolves them: the site's own recipient and subject
 * before the defaults, the sender before its fallback. Without a sender or
 * a recipient, the site saves submissions and sends no email.
 */
export function formNotificationSettingsForSite(emailSettings: EmailSettings, siteId: string) {
  return {
    formNotificationFrom: emailSettings.fromEmail || emailSettings.fallbackFromEmail || undefined,
    formNotificationTo: emailSettings.recipients.bySite[siteId] ?? emailSettings.recipients.default,
    formNotificationSubject: emailSettings.subjects?.bySite[siteId] ?? emailSettings.subjects?.default,
  };
}
