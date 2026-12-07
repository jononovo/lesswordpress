import { drizzle } from "drizzle-orm/d1";
import { createMiddleware } from "hono/factory";
import { refuseBuilderRequest } from "../builder-route-refusal";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { findMemberRole, normalizeMemberEmail } from "../members/member-records";
import { verifyAccessJwtEmail, type AccessApplicationSettings } from "./access-jwt-verification";

const LOCAL_DEVELOPMENT_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Signs every `/api/builder/*` request in as a member: the email comes from
 * the JWT Cloudflare Access sends, the role from the `users` table. A valid
 * token whose email isn't a member is refused with 403.
 */
export const signInMember = createMiddleware<BuilderWorkerContext>(async (c, next) => {
  const signedInEmail = await findSignedInEmail(c.req.raw, c.env);
  const role = await findMemberRole(drizzle(c.env.DB), signedInEmail);
  if (!role) {
    refuseBuilderRequest(403, { error: "no_access", message: `${signedInEmail} isn't a member. Ask an admin to add you.` });
  }
  c.set("signedInMember", { email: signedInEmail, role });
  await next();
});

async function findSignedInEmail(request: Request, builderWorkerEnv: BuilderWorkerEnv): Promise<string> {
  const accessApplicationSettings = readAccessApplicationSettings(builderWorkerEnv);
  if (!accessApplicationSettings) {
    // Local development only: LOCAL_DEVELOPMENT_MEMBER_EMAIL (from .dev.vars)
    // signs requests in without Access. It is honoured only while both Access
    // settings are empty and only for requests to localhost, so a deployed
    // builder, which has a real hostname, never acts on it.
    const localDevelopmentMemberEmail = builderWorkerEnv.LOCAL_DEVELOPMENT_MEMBER_EMAIL;
    if (localDevelopmentMemberEmail && LOCAL_DEVELOPMENT_HOSTNAMES.has(new URL(request.url).hostname)) {
      return normalizeMemberEmail(localDevelopmentMemberEmail);
    }
    refuseBuilderRequest(500, {
      error: "sign_in_not_set_up",
      message: "Sign-in isn't set up: set ACCESS_TEAM_DOMAIN and ACCESS_APPLICATION_AUDIENCE.",
    });
  }
  const accessJwt = request.headers.get("Cf-Access-Jwt-Assertion");
  const verifiedEmail = accessJwt ? await verifyAccessJwtEmail(accessJwt, accessApplicationSettings) : null;
  if (!verifiedEmail) refuseBuilderRequest(401, { error: "Unauthorized" });
  return normalizeMemberEmail(verifiedEmail);
}

/** Both Access settings, or undefined when neither is set; one without the other is a setup mistake. */
function readAccessApplicationSettings(builderWorkerEnv: BuilderWorkerEnv): AccessApplicationSettings | undefined {
  const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_APPLICATION_AUDIENCE: applicationAudience } = builderWorkerEnv;
  if (!teamDomain && !applicationAudience) return undefined;
  if (!teamDomain || !applicationAudience) {
    refuseBuilderRequest(500, {
      error: "sign_in_not_set_up",
      message: "Set both ACCESS_TEAM_DOMAIN and ACCESS_APPLICATION_AUDIENCE.",
    });
  }
  return { teamDomain, applicationAudience };
}
