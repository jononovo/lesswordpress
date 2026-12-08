import { createRemoteJWKSet, jwtVerify } from "jose";

/** The Cloudflare Access application in front of the builder. */
export interface AccessApplicationSettings {
  /** The team's Access domain, e.g. `example.cloudflareaccess.com`. */
  teamDomain: string;
  /** The application's audience (AUD) tag. */
  applicationAudience: string;
}

/** Who an Access JWT signs in: a person, by email, or a service token such as the CLI's, by its client ID. */
export type AccessJwtIdentity = { email: string } | { serviceTokenClientId: string };

/** Each team's signing certificates, fetched once per Worker instance and refreshed by jose. */
const accessCertificatesByTeamOrigin = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/**
 * Who the JWT Cloudflare Access sends with every request
 * (`Cf-Access-Jwt-Assertion`) signs in, once its signature checks out
 * against the team's certificates and it was issued by the team for this
 * application and hasn't expired. Null for any token that fails a check.
 */
export async function verifyAccessJwtIdentity(
  accessJwt: string,
  accessApplicationSettings: AccessApplicationSettings,
): Promise<AccessJwtIdentity | null> {
  const teamOrigin = `https://${accessApplicationSettings.teamDomain}`;
  let accessCertificates = accessCertificatesByTeamOrigin.get(teamOrigin);
  if (!accessCertificates) {
    accessCertificates = createRemoteJWKSet(new URL(`${teamOrigin}/cdn-cgi/access/certs`));
    accessCertificatesByTeamOrigin.set(teamOrigin, accessCertificates);
  }
  try {
    const { payload } = await jwtVerify(accessJwt, accessCertificates, {
      issuer: teamOrigin,
      audience: accessApplicationSettings.applicationAudience,
      algorithms: ["RS256"],
    });
    if (typeof payload.email === "string") return { email: payload.email };
    // A service token's JWT names its client ID, and no email.
    return typeof payload.common_name === "string" ? { serviceTokenClientId: payload.common_name } : null;
  } catch {
    return null;
  }
}
