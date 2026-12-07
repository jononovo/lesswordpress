import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { MEMBER_ROLES } from "../../database/users-table";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireMemberCapability } from "../role-permissions/builder-route-gates";
import { addMember, changeMemberRole, removeMember } from "./member-changes";
import { listMembers } from "./member-records";

const memberEmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(255));

/**
 * `/api/builder/members`: who may sign in to the builder, and their roles,
 * as hosted LessWordPress's members routes. Needs `members.manage`.
 */
export const memberRoutes = new Hono<BuilderWorkerContext>()
  .get("/", async (c) => {
    requireMemberCapability(c.var.signedInMember, "members.manage");
    return c.json({ items: await listMembers(drizzle(c.env.DB)) });
  })
  .post("/", zValidator("json", z.object({ email: memberEmailSchema, role: z.enum(MEMBER_ROLES) }), refuseInvalidBuilderRequest), async (c) => {
    requireMemberCapability(c.var.signedInMember, "members.manage");
    return c.json(await addMember(c.env, c.req.valid("json"), c.var.signedInMember.email), 201);
  })
  .patch(
    "/:email",
    zValidator("param", z.object({ email: memberEmailSchema }), refuseInvalidBuilderRequest),
    zValidator("json", z.object({ role: z.enum(MEMBER_ROLES) }), refuseInvalidBuilderRequest),
    async (c) => {
      requireMemberCapability(c.var.signedInMember, "members.manage");
      await changeMemberRole(drizzle(c.env.DB), c.req.valid("param").email, c.req.valid("json").role, c.var.signedInMember.email);
      return c.json({ ok: true });
    },
  )
  .delete("/:email", zValidator("param", z.object({ email: memberEmailSchema }), refuseInvalidBuilderRequest), async (c) => {
    requireMemberCapability(c.var.signedInMember, "members.manage");
    await removeMember(c.env, c.req.valid("param").email, c.var.signedInMember.email);
    return c.body(null, 204);
  });
