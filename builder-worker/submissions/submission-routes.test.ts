import { desc } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLogTable } from "../../database/audit-log-table";
import { submissionsTable } from "../../database/submissions-table";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const NEWS_CONTRIBUTOR = "news@example.org";
const FIRST_SUBMISSION_ID = "11111111-1111-4111-8111-111111111111";

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(NEWS_CONTRIBUTOR, "news-contributor");
  const submissions = [
    { id: FIRST_SUBMISSION_ID, siteId: "school", formType: "contact", status: "new", minutesAgo: 30 },
    { id: "22222222-2222-4222-8222-222222222222", siteId: "school", formType: "funder-inquiry", status: "new", minutesAgo: 20 },
    { id: "33333333-3333-4333-8333-333333333333", siteId: "clinic", formType: "contact", status: "archived", minutesAgo: 10 },
  ] as const;
  for (const submission of submissions) {
    await builderPlatform.database.insert(submissionsTable).values({
      id: submission.id,
      siteId: submission.siteId,
      formType: submission.formType,
      status: submission.status,
      payload: { message: `From ${submission.siteId}` },
      contactEmail: "visitor@example.org",
      createdAt: new Date(Date.now() - submission.minutesAgo * 60_000),
    });
  }
});

afterAll(() => builderPlatform.dispose());

async function listSubmissionIds(query = "") {
  const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, `/api/builder/submissions${query}`);
  const { items, total } = await response.json<{ items: { id: string }[]; total: number }>();
  return { ids: items.map((submission) => submission.id.slice(0, 1)), total };
}

describe("the submissions inbox", () => {
  it("lists submissions newest first, filtered by site, form type and status, a page at a time", async () => {
    expect(await listSubmissionIds()).toEqual({ ids: ["3", "2", "1"], total: 3 });
    expect(await listSubmissionIds("?siteId=school")).toEqual({ ids: ["2", "1"], total: 2 });
    expect(await listSubmissionIds("?formType=contact")).toEqual({ ids: ["3", "1"], total: 2 });
    expect(await listSubmissionIds("?status=new&siteId=school&formType=funder-inquiry")).toEqual({ ids: ["2"], total: 1 });
    expect(await listSubmissionIds("?limit=1&offset=1")).toEqual({ ids: ["2"], total: 3 });
    expect((await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/submissions?status=spam")).status).toBe(400);
  });

  it("reads one submission", async () => {
    const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, `/api/builder/submissions/${FIRST_SUBMISSION_ID}`);
    expect(await response.json()).toMatchObject({
      id: FIRST_SUBMISSION_ID,
      siteId: "school",
      formType: "contact",
      payload: { message: "From school" },
      contactEmail: "visitor@example.org",
      status: "new",
    });
    expect((await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/submissions/44444444-4444-4444-8444-444444444444")).status).toBe(404);
    expect((await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/submissions/not-an-id")).status).toBe(400);
  });

  it("changes a submission's status and records it", async () => {
    const response = await builderPlatform.sendJsonAs(NEWS_CONTRIBUTOR, "PATCH", `/api/builder/submissions/${FIRST_SUBMISSION_ID}`, {
      status: "reviewed",
    });

    expect(await response.json()).toEqual({ ok: true });
    expect(await listSubmissionIds("?status=reviewed")).toEqual({ ids: ["1"], total: 1 });
    const [statusEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
    expect(statusEntry).toMatchObject({
      action: "submission.update",
      actorEmail: NEWS_CONTRIBUTOR,
      target: FIRST_SUBMISSION_ID,
      metadata: { siteId: "school", status: { from: "new", to: "reviewed" } },
    });
    const badStatus = await builderPlatform.sendJsonAs(NEWS_CONTRIBUTOR, "PATCH", `/api/builder/submissions/${FIRST_SUBMISSION_ID}`, { status: "spam" });
    expect(badStatus.status).toBe(400);
  });
});
