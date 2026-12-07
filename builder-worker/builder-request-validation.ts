import type { Context } from "hono";

interface RequestValidationIssue {
  path: readonly PropertyKey[];
  message: string;
}

/**
 * zValidator's hook for every builder route: a request that doesn't match
 * its Zod schema gets 400 and the first problem, e.g. `{ error: "role:
 * Invalid option" }`.
 */
export function refuseInvalidBuilderRequest(
  validationResult: { success: true } | { success: false; error: { issues: readonly RequestValidationIssue[] } },
  c: Context,
) {
  if (validationResult.success) return;
  const [firstIssue] = validationResult.error.issues;
  const issuePath = firstIssue?.path.map(String).join(".");
  return c.json({ error: firstIssue ? `${issuePath || "request"}: ${firstIssue.message}` : "Invalid request" }, 400);
}
