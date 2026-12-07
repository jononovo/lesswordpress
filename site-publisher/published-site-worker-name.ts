/** Site ids become Worker names and addresses: lowercase words joined by single dashes, as hosted LessWordPress allows. */
const SITE_ID_RULE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const SITE_ID_MAX_LENGTH = 30;

export function isValidSiteId(siteId: string): boolean {
  return SITE_ID_RULE.test(siteId) && siteId.length <= SITE_ID_MAX_LENGTH;
}

export function publishedSiteWorkerNameForSite(siteId: string): string {
  if (!isValidSiteId(siteId)) {
    throw new Error(
      `The site id "${siteId}" in config.json must be lowercase letters and digits joined by single dashes, at most ${SITE_ID_MAX_LENGTH} characters.`,
    );
  }
  return `lesswordpress-site-${siteId}`;
}
