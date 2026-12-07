import { buildStaticSiteFiles } from "../site-renderer/build-static-site-files";
import { openSiteToRender, siteDisplayName, siteId } from "../site-renderer/site-config";
import { publishStaticSite } from "../site-publisher/publish-static-site";
import { PUBLISHED_SITE_WORKER_MODULE_CODE } from "../site-publisher/published-site-worker-module-code";
import { openDiskSiteFolder } from "./disk-site-folder";

/** `preview` and `publish`: build a site folder and upload it to its own Worker on Cloudflare. */
export async function publishSiteFolder(
  siteFolderPath: string,
  publishOptions: { makeLive: boolean; siteHostname: string | undefined },
): Promise<void> {
  const installEnvironment = readInstallEnvironment();
  const siteFolder = openDiskSiteFolder(siteFolderPath);
  const site = await openSiteToRender(siteFolder);
  const staticSiteFiles = await buildStaticSiteFiles(siteFolder, {
    turnstileSiteKey: installEnvironment.turnstileSiteKey,
  });

  const publication = await publishStaticSite(
    {
      cloudflareApiToken: installEnvironment.cloudflareApiToken,
      cloudflareAccountId: installEnvironment.cloudflareAccountId,
    },
    {
      siteId: siteId(site),
      siteDisplayName: siteDisplayName(site) || siteId(site),
      staticSiteFiles,
      installSettings: installEnvironment.installSettings,
      publishedSiteWorkerModuleCode: PUBLISHED_SITE_WORKER_MODULE_CODE,
      makeLive: publishOptions.makeLive,
      siteHostname: publishOptions.siteHostname,
    },
  );

  console.log(`Site: ${siteId(site)} (Worker ${publication.publishedSiteWorkerName}), ${staticSiteFiles.size} files`);
  console.log(`Version: ${publication.versionId}`);
  console.log(`Preview link: ${publication.previewLink ?? "none (the account has no workers.dev subdomain yet)"}`);
  console.log(publication.isLive ? "Live: yes" : "Live: no. Run publish to make it live.");
  if (publication.siteHostnames.length > 0) console.log(`Domains: ${publication.siteHostnames.join(", ")}`);
}

/** The install's settings from the environment (`.env`, loaded by `npm run lesswordpress`). */
function readInstallEnvironment() {
  const requiredSetting = (settingName: string): string => {
    const settingValue = process.env[settingName];
    if (!settingValue) throw new Error(`${settingName} isn't set. Add it to .env (see .env.example).`);
    return settingValue;
  };
  const optionalSetting = (settingName: string): string | undefined => process.env[settingName] || undefined;
  return {
    cloudflareAccountId: requiredSetting("CLOUDFLARE_ACCOUNT_ID"),
    cloudflareApiToken: requiredSetting("CLOUDFLARE_API_TOKEN"),
    turnstileSiteKey: optionalSetting("LESSWORDPRESS_TURNSTILE_SITE_KEY"),
    installSettings: {
      ipHashSalt: requiredSetting("LESSWORDPRESS_IP_HASH_SALT"),
      turnstileSecretKey: optionalSetting("LESSWORDPRESS_TURNSTILE_SECRET_KEY"),
      formNotificationFrom: optionalSetting("LESSWORDPRESS_FORM_NOTIFICATION_FROM"),
      formNotificationTo: optionalSetting("LESSWORDPRESS_FORM_NOTIFICATION_TO"),
      formNotificationSubject: optionalSetting("LESSWORDPRESS_FORM_NOTIFICATION_SUBJECT"),
    },
  };
}
