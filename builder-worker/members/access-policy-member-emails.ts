import { cloudflareAccountApiPath, requestCloudflareApi, type CloudflareAccountCredentials } from "../../site-publisher/cloudflare-api-request";
import { findCloudflareAccountCredentials } from "../cloudflare-account-credentials";

/** A rule in an Access policy's `include` list; `{ email: { email } }` lets one address in. */
type AccessPolicyRule = Record<string, unknown>;

interface AccessPolicy {
  include: AccessPolicyRule[];
  [policyField: string]: unknown;
}

/** Fields Cloudflare sets on a policy, which aren't sent back when it is updated. */
const READ_ONLY_ACCESS_POLICY_FIELDS = ["id", "created_at", "updated_at", "app_count", "reusable"];

/**
 * The Access policy that lets the builder's members sign in, with the
 * account it's on. Null while CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN or
 * ACCESS_POLICY_ID isn't set, as in local development, where member
 * changes don't reach Access.
 */
export function findMembersAccessPolicy(builderWorkerEnv: BuilderWorkerEnv) {
  const credentials = findCloudflareAccountCredentials(builderWorkerEnv);
  if (!credentials || !builderWorkerEnv.ACCESS_POLICY_ID) return null;
  return { credentials, accessPolicyId: builderWorkerEnv.ACCESS_POLICY_ID };
}

/**
 * Makes the policy's email rules exactly the members' emails, through
 * Cloudflare's API. Its other rules, such as a service token, stay.
 */
export async function setAccessPolicyMemberEmails(
  membersAccessPolicy: { credentials: CloudflareAccountCredentials; accessPolicyId: string },
  memberEmails: string[],
): Promise<void> {
  const { credentials, accessPolicyId } = membersAccessPolicy;
  const accessPolicyPath = cloudflareAccountApiPath(credentials, `/access/policies/${encodeURIComponent(accessPolicyId)}`);
  const accessPolicy = await requestCloudflareApi<AccessPolicy>(credentials, accessPolicyPath, { method: "GET" });
  const updatedAccessPolicy: AccessPolicy = {
    ...Object.fromEntries(Object.entries(accessPolicy).filter(([policyField]) => !READ_ONLY_ACCESS_POLICY_FIELDS.includes(policyField))),
    include: [
      ...accessPolicy.include.filter((accessPolicyRule) => !("email" in accessPolicyRule)),
      ...memberEmails.map((memberEmail) => ({ email: { email: memberEmail } })),
    ],
  };
  await requestCloudflareApi(credentials, accessPolicyPath, { method: "PUT", jsonBody: updatedAccessPolicy });
}
