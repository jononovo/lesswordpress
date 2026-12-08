import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import builderApi from "../builder-worker-entry";

const TEST_TEAM_DOMAIN = "lesswordpress-test.cloudflareaccess.com";
const TEST_APPLICATION_AUDIENCE = "test-application-audience";
const ACCESS_SETTINGS = { ACCESS_TEAM_DOMAIN: TEST_TEAM_DOMAIN, ACCESS_APPLICATION_AUDIENCE: TEST_APPLICATION_AUDIENCE };

let builderPlatform: BuilderPlatformForTests;
let accessSigningKey: CryptoKey;

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember("thandi@example.org", "editor");

  // The team's Access certificates, as https://<team domain>/cdn-cgi/access/certs serves them.
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  accessSigningKey = privateKey;
  const publicJwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256" };
  const originalFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
    String(input) === `https://${TEST_TEAM_DOMAIN}/cdn-cgi/access/certs`
      ? Promise.resolve(Response.json({ keys: [publicJwk] }))
      : originalFetch(input, init),
  );
});

afterEach(() => {
  vi.clearAllMocks();
});

afterAll(async () => {
  vi.restoreAllMocks();
  await builderPlatform.dispose();
});

/** An Access JWT: a person's, with `email`, or a service token's, with `serviceTokenClientId` as its common_name. */
function signAccessJwt(claims: { email?: string; serviceTokenClientId?: string; audience?: string; issuer?: string; expiresIn?: string }) {
  return new SignJWT({ ...(claims.email && { email: claims.email }), ...(claims.serviceTokenClientId && { common_name: claims.serviceTokenClientId }) })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(claims.issuer ?? `https://${TEST_TEAM_DOMAIN}`)
    .setAudience(claims.audience ?? TEST_APPLICATION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(claims.expiresIn ?? "5m")
    .sign(accessSigningKey);
}

function requestMe(headers: Record<string, string>, envOverrides: Partial<BuilderWorkerEnv>, origin = "https://builder.example.org") {
  return builderApi.request(`${origin}/api/builder/me`, { headers }, { ...builderPlatform.builderWorkerEnv, ...envOverrides });
}

describe("signing in through Cloudflare Access", () => {
  it("signs a member in with Access's JWT and answers who they are", async () => {
    const accessJwt = await signAccessJwt({ email: "Thandi@Example.org" });
    const response = await requestMe({ "Cf-Access-Jwt-Assertion": accessJwt }, ACCESS_SETTINGS);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: "thandi@example.org", role: "editor" });
  });

  it("refuses a valid token whose email isn't a member", async () => {
    const accessJwt = await signAccessJwt({ email: "stranger@example.org" });
    const response = await requestMe({ "Cf-Access-Jwt-Assertion": accessJwt }, ACCESS_SETTINGS);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "no_access" });
  });

  it("refuses a request without a token, or with one for another application, expired or without an email", async () => {
    const refusedTokens = [
      undefined,
      await signAccessJwt({ email: "thandi@example.org", audience: "another-application" }),
      await signAccessJwt({ email: "thandi@example.org", issuer: "https://another-team.cloudflareaccess.com" }),
      await signAccessJwt({ email: "thandi@example.org", expiresIn: "-1m" }),
      await signAccessJwt({}),
      "not-a-jwt",
    ];
    for (const accessJwt of refusedTokens) {
      const response = await requestMe(accessJwt ? { "Cf-Access-Jwt-Assertion": accessJwt } : {}, ACCESS_SETTINGS);
      expect(response.status, String(accessJwt)).toBe(401);
    }
  });

  it("signs the CLI's service token in as the member the owner named, and no other service token", async () => {
    const cliSettings = { ...ACCESS_SETTINGS, CLI_ACCESS_CLIENT_ID: "cli-token.access", CLI_MEMBER_EMAIL: "Thandi@Example.org" };
    const cliJwt = await signAccessJwt({ serviceTokenClientId: "cli-token.access" });
    const response = await requestMe({ "Cf-Access-Jwt-Assertion": cliJwt }, cliSettings);
    expect(await response.json()).toEqual({ email: "thandi@example.org", role: "editor" });

    const otherServiceTokenJwt = await signAccessJwt({ serviceTokenClientId: "another-token.access" });
    expect((await requestMe({ "Cf-Access-Jwt-Assertion": otherServiceTokenJwt }, cliSettings)).status).toBe(401);
    // Until the owner names one, no service token signs in.
    expect((await requestMe({ "Cf-Access-Jwt-Assertion": cliJwt }, ACCESS_SETTINGS)).status).toBe(401);
  });

  it("leaves the health check open", async () => {
    const response = await builderApi.request("/api/health", {}, { ...builderPlatform.builderWorkerEnv, ...ACCESS_SETTINGS });
    expect(response.status).toBe(200);
  });
});

describe("signing in for local development", () => {
  it("acts as LOCAL_DEVELOPMENT_MEMBER_EMAIL on localhost while the Access settings are empty", async () => {
    const response = await requestMe({}, { LOCAL_DEVELOPMENT_MEMBER_EMAIL: "thandi@example.org" }, "http://localhost:5173");
    expect(await response.json()).toEqual({ email: "thandi@example.org", role: "editor" });
  });

  it("ignores it once Access is set up", async () => {
    const response = await requestMe({}, { ...ACCESS_SETTINGS, LOCAL_DEVELOPMENT_MEMBER_EMAIL: "thandi@example.org" }, "http://localhost:5173");
    expect(response.status).toBe(401);
  });

  it("ignores it on any address but localhost", async () => {
    const response = await requestMe({}, { LOCAL_DEVELOPMENT_MEMBER_EMAIL: "thandi@example.org" }, "https://builder.example.org");
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: "sign_in_not_set_up" });
  });

  it("refuses everything when only one Access setting is set", async () => {
    const accessJwt = await signAccessJwt({ email: "thandi@example.org" });
    const response = await requestMe({ "Cf-Access-Jwt-Assertion": accessJwt }, { ACCESS_TEAM_DOMAIN: TEST_TEAM_DOMAIN });
    expect(response.status).toBe(500);
  });
});
