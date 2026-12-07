import { Hono } from "hono";
import type { BuilderWorkerContext } from "../builder-worker-context";

/**
 * `GET /api/builder/me`: who is signed in, and their role, for the screens
 * and the CLI to show. Every route checks the role again for itself.
 */
export const signedInMemberRoutes = new Hono<BuilderWorkerContext>().get("/me", (c) => {
  const { email, role } = c.var.signedInMember;
  return c.json({ email, role });
});
