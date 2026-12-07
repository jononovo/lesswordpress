import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeCloudflareApi, testCredentials, type RecordedCloudflareApiCall } from "../../site-publisher/fake-cloudflare-api-for-tests";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";
const ACCESS_POLICY_SETTINGS = {
  CLOUDFLARE_ACCOUNT_ID: testCredentials.cloudflareAccountId,
  CLOUDFLARE_API_TOKEN: testCredentials.cloudflareApiToken,
  ACCESS_POLICY_ID: "members-policy",
};

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(EDITOR, "editor");
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => builderPlatform.dispose());

function changeMembers(method: string, apiPath: string, requestBody?: unknown, memberEmail = ADMIN) {
  return builderPlatform.requestAs(
    memberEmail,
    `/api/builder/members${apiPath}`,
    requestBody === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(requestBody) },
    ACCESS_POLICY_SETTINGS,
  );
}

async function memberEmails() {
  const response = await builderPlatform.requestAs(ADMIN, "/api/builder/members");
  return (await response.json<{ items: { email: string }[] }>()).items.map((member) => member.email);
}

/** The members' Access policy as Cloudflare answers it: a service token rule, one email, and read-only fields. */
function answerAccessPolicy(apiCall: RecordedCloudflareApiCall) {
  if (apiCall.method === "GET") {
    return {
      result: {
        id: "members-policy",
        name: "LessWordPress members",
        decision: "allow",
        include: [{ service_token: { token_id: "cli-token" } }, { email: { email: ADMIN } }],
        exclude: [],
        require: [],
        session_duration: "24h",
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
        app_count: 1,
        reusable: true,
      },
    };
  }
  return { result: apiCall.jsonBody };
}

describe("members", () => {
  it("adds a member and lets their email in through the Access policy, keeping its other rules", async () => {
    const recordedCalls = fakeCloudflareApi(answerAccessPolicy);

    const response = await changeMembers("POST", "", { email: " Thandi@Example.org ", role: "news-contributor" });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ email: "thandi@example.org", role: "news-contributor" });
    expect(recordedCalls.map((apiCall) => `${apiCall.method} ${apiCall.url.pathname}`)).toEqual([
      "GET /client/v4/accounts/test-account/access/policies/members-policy",
      "PUT /client/v4/accounts/test-account/access/policies/members-policy",
    ]);
    expect(recordedCalls[1]?.jsonBody).toEqual({
      name: "LessWordPress members",
      decision: "allow",
      include: [
        { service_token: { token_id: "cli-token" } },
        { email: { email: ADMIN } },
        { email: { email: EDITOR } },
        { email: { email: "thandi@example.org" } },
      ],
      exclude: [],
      require: [],
      session_duration: "24h",
    });
    const meResponse = await builderPlatform.requestAs("thandi@example.org", "/api/builder/me");
    expect(await meResponse.json()).toEqual({ email: "thandi@example.org", role: "news-contributor" });
  });

  it("changes a role without touching Access", async () => {
    await builderPlatform.addMember("lerato@example.org", "news-contributor");
    const recordedCalls = fakeCloudflareApi(answerAccessPolicy);

    const response = await changeMembers("PATCH", "/lerato@example.org", { role: "editor" });

    expect(await response.json()).toEqual({ ok: true });
    expect(recordedCalls).toEqual([]);
    const meResponse = await builderPlatform.requestAs("lerato@example.org", "/api/builder/me");
    expect(await meResponse.json()).toMatchObject({ role: "editor" });
  });

  it("removes a member from the Access policy and the members", async () => {
    await builderPlatform.addMember("leaving@example.org", "editor");
    const recordedCalls = fakeCloudflareApi(answerAccessPolicy);

    const response = await changeMembers("DELETE", "/leaving@example.org");

    expect(response.status).toBe(204);
    const putCall = recordedCalls.find((apiCall) => apiCall.method === "PUT");
    expect(putCall?.jsonBody.include).not.toContainEqual({ email: { email: "leaving@example.org" } });
    expect(await memberEmails()).not.toContain("leaving@example.org");
    expect((await builderPlatform.requestAs("leaving@example.org", "/api/builder/me")).status).toBe(403);
  });

  it("saves nothing when Cloudflare refuses the policy change", async () => {
    fakeCloudflareApi((apiCall) => (apiCall.method === "PUT" ? { httpStatus: 403, errors: [{ code: 10000, message: "Authentication error" }] } : answerAccessPolicy(apiCall)));
    const response = await changeMembers("POST", "", { email: "refused@example.org", role: "editor" });
    expect(response.status).toBe(502);
    expect(await memberEmails()).not.toContain("refused@example.org");
  });

  it("keeps the last admin", async () => {
    fakeCloudflareApi(answerAccessPolicy);
    expect((await changeMembers("PATCH", `/${ADMIN}`, { role: "editor" })).status).toBe(400);
    expect((await changeMembers("DELETE", `/${ADMIN}`)).status).toBe(400);

    await builderPlatform.addMember("second-admin@example.org", "admin");
    expect((await changeMembers("PATCH", "/second-admin@example.org", { role: "editor" })).status).toBe(200);
    expect((await changeMembers("PATCH", `/${ADMIN}`, { role: "editor" })).status).toBe(400);
  });

  it("refuses duplicates, strangers, bad input and members without members.manage", async () => {
    fakeCloudflareApi(answerAccessPolicy);
    expect((await changeMembers("POST", "", { email: EDITOR, role: "editor" })).status).toBe(400);
    expect((await changeMembers("POST", "", { email: "not-an-email", role: "editor" })).status).toBe(400);
    expect((await changeMembers("POST", "", { email: "someone@example.org", role: "owner" })).status).toBe(400);
    expect((await changeMembers("PATCH", "/stranger@example.org", { role: "editor" })).status).toBe(404);
    expect((await changeMembers("DELETE", "/stranger@example.org")).status).toBe(404);
    expect((await builderPlatform.requestAs(EDITOR, "/api/builder/members")).status).toBe(403);
    expect((await changeMembers("POST", "", { email: "x@example.org", role: "editor" }, EDITOR)).status).toBe(403);
  });

  it("changes members without Access when the policy isn't set up, as in local development", async () => {
    const recordedCalls = fakeCloudflareApi(answerAccessPolicy);
    const response = await builderPlatform.sendJsonAs(ADMIN, "POST", "/api/builder/members", { email: "local@example.org", role: "editor" });
    expect(response.status).toBe(201);
    expect(recordedCalls).toEqual([]);
  });
});
