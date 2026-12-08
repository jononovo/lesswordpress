import { connectBuilderApiClient } from "../builder-app/builder-api/builder-api-client";
import { requiredSetting } from "./cli-settings";

/**
 * Points the builder app's API client at the builder in `.env`, signed in
 * with the CLI's Cloudflare Access service token, so the CLI's commands run
 * the app's own request code. The builder acts for the member its
 * CLI_MEMBER_EMAIL names.
 */
export function connectToBuilder(): void {
  const builderAddress = requiredSetting("LESSWORDPRESS_BUILDER_URL");
  connectBuilderApiClient({
    builderAddress,
    requestHeaders: {
      "CF-Access-Client-Id": requiredSetting("LESSWORDPRESS_ACCESS_CLIENT_ID"),
      "CF-Access-Client-Secret": requiredSetting("LESSWORDPRESS_ACCESS_CLIENT_SECRET"),
      // The builder refuses a change sent from another site, so the CLI's come from the builder's own.
      Origin: new URL(builderAddress).origin,
    },
  });
}
