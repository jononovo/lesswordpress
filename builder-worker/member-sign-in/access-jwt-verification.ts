import { createRemoteJWKSet, errors, jwtVerify } from "jose";

/** The Cloudflare Access application in front of the builder. */
export interface AccessApplicationSettings {
  /** The team's Access domain, e.g. `example.cloudflareaccess.com`. */
  teamDomain: string;
  /** The application's audience (AUD) tag. */
  applicationAudience: string;
}

/** Each team's signing certificates, fetched once per Worker instance and refreshed by jose. */
const accessCertificatesByTeamOrigin = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/**
 * The signed-in person's email from the JWT Cloudflare Access sends with
 * every request (`Cf-Access-Jwt-Assertion`), once its signature checks
 * out against the team's certificates and it was issued by the team for
 * this application and hasn't expired. Null for any token that fails a
 * check, and for a service token, which has no email.
 */
export async function verifyAccessJwtEmail(
  accessJwt: string,
  accessApplicationSettings: AccessApplicationSettings,
): Promise<string | null> {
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
    return typeof payload.email === "string" ? payload.email : null;
  } catch (verificationError) {
    if (isRejectedToken(verificationError)) return null;
    throw verificationError;
  }
}

/** A token that failed a check, as opposed to the certificates being unreachable or unreadable, which is the builder's problem. */
function isRejectedToken(verificationError: unknown): boolean {
  return (
    verificationError instanceof errors.JOSEError &&
    !(verificationError instanceof errors.JWKSTimeout) &&
    !(verificationError instanceof errors.JWKSInvalid) &&
    verificationError.code !== errors.JOSEError.code
  );
}
