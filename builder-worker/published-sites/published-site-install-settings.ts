import type { PublishedSiteInstallSettings } from "../../site-publisher/publish-static-site";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { formNotificationSettingsForSite, loadEmailSettings } from "../master-files/email-settings";

/** The install's settings a site's published Worker gets: the builder's secrets, and the email settings from Master Files. */
export async function publishedSiteInstallSettings(builderWorkerEnv: BuilderWorkerEnv, siteId: string): Promise<PublishedSiteInstallSettings> {
  if (!builderWorkerEnv.IP_HASH_SALT) {
    refuseBuilderRequest(503, { error: "Publishing needs IP_HASH_SALT, which salts the visitor IP hashes saved with submissions." });
  }
  return {
    ipHashSalt: builderWorkerEnv.IP_HASH_SALT,
    turnstileSecretKey: builderWorkerEnv.TURNSTILE_SECRET_KEY || undefined,
    ...formNotificationSettingsForSite(await loadEmailSettings(builderWorkerEnv.SITE_FILES), siteId),
  };
}
