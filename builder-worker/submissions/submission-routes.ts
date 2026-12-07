import { zValidator } from "@hono/zod-validator";
import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { SUBMISSION_STATUSES } from "../../database/submission-statuses";
import { submissionsTable } from "../../database/submissions-table";
import { FORM_TYPES } from "../../published-site-worker/form-types";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";

const submissionListQuerySchema = z.object({
  siteId: z.string().max(64).optional(),
  formType: z.enum(FORM_TYPES).optional(),
  status: z.enum(SUBMISSION_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const submissionParamsSchema = z.object({ submissionId: z.uuid() });

/**
 * `/api/builder/submissions`: the form inbox, which every member sees, as
 * in hosted LessWordPress. Newest first, filtered by site, form type and
 * status, a page at a time.
 */
export const submissionRoutes = new Hono<BuilderWorkerContext>()
  .get("/", zValidator("query", submissionListQuerySchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const { siteId, formType, status, limit, offset } = c.req.valid("query");
    const filters: SQL[] = [];
    if (siteId) filters.push(eq(submissionsTable.siteId, siteId));
    if (formType) filters.push(eq(submissionsTable.formType, formType));
    if (status) filters.push(eq(submissionsTable.status, status));
    const [items, [submissionCount]] = await Promise.all([
      database
        .select()
        .from(submissionsTable)
        .where(and(...filters))
        .orderBy(desc(submissionsTable.createdAt))
        .limit(limit)
        .offset(offset),
      database.select({ total: count() }).from(submissionsTable).where(and(...filters)),
    ]);
    return c.json({ items, total: submissionCount?.total ?? 0 });
  })
  .get("/:submissionId", zValidator("param", submissionParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const [submission] = await drizzle(c.env.DB)
      .select()
      .from(submissionsTable)
      .where(eq(submissionsTable.id, c.req.valid("param").submissionId))
      .limit(1);
    if (!submission) refuseBuilderRequest(404, { error: "Not found" });
    return c.json(submission);
  });
