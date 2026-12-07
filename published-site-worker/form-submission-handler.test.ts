import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import { handleFormSubmission } from "./form-submission-handler";

const databaseMigrationSqlByPath = import.meta.glob<string>("../database/migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

let platformProxy: PlatformProxy<PublishedSiteWorkerEnv>;

beforeAll(async () => {
  platformProxy = await getPlatformProxy<PublishedSiteWorkerEnv>({
    configPath: "published-site-worker/wrangler.jsonc",
    persist: false,
  });
  for (const migrationSql of Object.values(databaseMigrationSqlByPath)) {
    for (const migrationStatement of migrationSql.split("--> statement-breakpoint")) {
      if (migrationStatement.trim()) await platformProxy.env.DB.prepare(migrationStatement).run();
    }
  }
});

afterAll(() => platformProxy.dispose());

const validContactPayload = {
  firstName: "Thandi",
  lastName: "Mokoena",
  email: "thandi@example.com",
  phone: "",
  message: "Can our school join?",
  website: "",
};

function createFormSubmissionRequest(requestBody: unknown): Request {
  return new Request("https://example.org/api/forms/submit", {
    method: "POST",
    headers: { "content-type": "application/json", "CF-Connecting-IP": "203.0.113.7" },
    body: JSON.stringify(requestBody),
  });
}

function createTestWorkerContext(envOverrides: Partial<PublishedSiteWorkerEnv> = {}) {
  const sentEmails: unknown[] = [];
  const backgroundWork: Promise<unknown>[] = [];
  const publishedSiteWorkerEnv: PublishedSiteWorkerEnv = {
    ...platformProxy.env,
    FORM_EMAIL: {
      send: async (emailMessage: unknown) => {
        sentEmails.push(emailMessage);
        return { messageId: "test-message" };
      },
    } as unknown as SendEmail,
    ...envOverrides,
  };
  const executionContext = {
    waitUntil: (promise: Promise<unknown>) => backgroundWork.push(promise),
    passThroughOnException: () => {},
  } as unknown as ExecutionContext;
  return { publishedSiteWorkerEnv, executionContext, sentEmails, backgroundWork };
}

async function countStoredSubmissions(): Promise<number> {
  const countRow = await platformProxy.env.DB.prepare("SELECT COUNT(*) AS total FROM submissions").first<{ total: number }>();
  return countRow?.total ?? 0;
}

describe("form submissions on a published site", () => {
  it("stores a valid submission and emails the notification address", async () => {
    const { publishedSiteWorkerEnv, executionContext, sentEmails, backgroundWork } = createTestWorkerContext({
      FORM_NOTIFICATION_TO: "owner@example.org",
      FORM_NOTIFICATION_FROM: "forms@example.org",
    });

    const response = await handleFormSubmission(
      createFormSubmissionRequest({ siteId: "local-site", formType: "contact", pagePath: "contact", payload: validContactPayload }),
      publishedSiteWorkerEnv,
      executionContext,
    );
    await Promise.all(backgroundWork);

    expect(response.status).toBe(200);
    const { id } = await response.json<{ ok: true; id: string }>();
    const storedSubmission = await platformProxy.env.DB.prepare("SELECT * FROM submissions WHERE id = ?")
      .bind(id)
      .first<Record<string, unknown>>();
    expect(storedSubmission).toMatchObject({
      site_id: "local-site",
      form_type: "contact",
      page_path: "contact",
      contact_email: "thandi@example.com",
      status: "new",
    });
    expect(JSON.parse(String(storedSubmission?.payload))).not.toHaveProperty("website");
    expect(storedSubmission?.ip_hash).toMatch(/^[0-9a-f]{32}$/);
    expect(sentEmails).toEqual([
      expect.objectContaining({
        to: "owner@example.org",
        from: "forms@example.org",
        replyTo: "thandi@example.com",
        subject: "[Local site] New contact submission",
      }),
    ]);
  });

  it("refuses a submission for another site", async () => {
    const { publishedSiteWorkerEnv, executionContext } = createTestWorkerContext();
    const response = await handleFormSubmission(
      createFormSubmissionRequest({ siteId: "other-site", formType: "contact", payload: validContactPayload }),
      publishedSiteWorkerEnv,
      executionContext,
    );
    expect(response.status).toBe(404);
  });

  it("drops a honeypot submission without storing it", async () => {
    const { publishedSiteWorkerEnv, executionContext } = createTestWorkerContext();
    const storedBefore = await countStoredSubmissions();
    const response = await handleFormSubmission(
      createFormSubmissionRequest({
        siteId: "local-site",
        formType: "contact",
        payload: { ...validContactPayload, website: "https://spam.example" },
      }),
      publishedSiteWorkerEnv,
      executionContext,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(await countStoredSubmissions()).toBe(storedBefore);
  });

  it("answers with the first invalid field", async () => {
    const { publishedSiteWorkerEnv, executionContext } = createTestWorkerContext();
    const response = await handleFormSubmission(
      createFormSubmissionRequest({
        siteId: "local-site",
        formType: "contact",
        payload: { ...validContactPayload, email: "not-an-email" },
      }),
      publishedSiteWorkerEnv,
      executionContext,
    );
    expect(response.status).toBe(400);
    expect((await response.json<{ error: string }>()).error).toMatch(/^email: /);
  });

  it("requires a passing spam check when a Turnstile secret is set", async () => {
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
      String(input).startsWith("https://challenges.cloudflare.com/")
        ? Promise.resolve(Response.json({ success: false }))
        : originalFetch(input, init),
    );
    const { publishedSiteWorkerEnv, executionContext } = createTestWorkerContext({ TURNSTILE_SECRET_KEY: "test-secret" });
    const storedBefore = await countStoredSubmissions();

    const response = await handleFormSubmission(
      createFormSubmissionRequest({
        siteId: "local-site",
        formType: "contact",
        payload: validContactPayload,
        turnstileToken: "spam-token",
      }),
      publishedSiteWorkerEnv,
      executionContext,
    );

    fetchSpy.mockRestore();
    expect(response.status).toBe(403);
    expect(await countStoredSubmissions()).toBe(storedBefore);
  });

  it("stores the submission without email when no notification address is set", async () => {
    const { publishedSiteWorkerEnv, executionContext, sentEmails, backgroundWork } = createTestWorkerContext();
    const response = await handleFormSubmission(
      createFormSubmissionRequest({ siteId: "local-site", formType: "contact", payload: validContactPayload }),
      publishedSiteWorkerEnv,
      executionContext,
    );
    await Promise.all(backgroundWork);
    expect(response.status).toBe(200);
    expect(sentEmails).toEqual([]);
  });
});
