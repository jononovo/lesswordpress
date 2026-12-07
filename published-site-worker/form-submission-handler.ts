import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import { submissionsTable } from "../database/submissions-table";
import { sendFormNotificationEmail } from "./form-notification-email";
import { FORM_PAYLOAD_SCHEMAS_BY_FORM_TYPE } from "./form-submission-schemas";
import { FORM_TYPES } from "./form-types";
import { verifyTurnstileToken } from "./turnstile-token-verification";
import { hashVisitorIp } from "./visitor-ip-hash";

const formSubmissionRequestSchema = z.object({
  siteId: z.string().min(1).max(64),
  formType: z.enum(FORM_TYPES),
  pagePath: z.string().max(255).nullable().optional(),
  payload: z.record(z.string(), z.unknown()),
  turnstileToken: z.string().max(2048).optional(),
});

/** `POST /api/forms/submit` on a published site: check, store, then email in the background. */
export async function handleFormSubmission(
  request: Request,
  publishedSiteWorkerEnv: PublishedSiteWorkerEnv,
  executionContext: ExecutionContext,
): Promise<Response> {
  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedRequest = formSubmissionRequestSchema.safeParse(requestBody);
  if (!parsedRequest.success) {
    return Response.json({ error: "Invalid submission shape" }, { status: 400 });
  }
  const { siteId, formType, pagePath, payload, turnstileToken } = parsedRequest.data;
  if (siteId !== publishedSiteWorkerEnv.SITE_ID) {
    return Response.json({ error: "Unknown site" }, { status: 404 });
  }

  const visitorIp = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (publishedSiteWorkerEnv.TURNSTILE_SECRET_KEY) {
    const passedSpamCheck = await verifyTurnstileToken({
      turnstileSecretKey: publishedSiteWorkerEnv.TURNSTILE_SECRET_KEY,
      turnstileToken,
      visitorIp,
    });
    if (!passedSpamCheck) {
      return Response.json({ error: "The spam check failed. Please try again." }, { status: 403 });
    }
  }

  // Honeypot: accept silently and drop, so bots aren't told.
  if (typeof payload.website === "string" && payload.website.length > 0) {
    console.warn(`Honeypot triggered on ${siteId} (${formType}), dropping submission`);
    return Response.json({ ok: true });
  }

  const parsedPayload = FORM_PAYLOAD_SCHEMAS_BY_FORM_TYPE[formType].safeParse(payload);
  if (!parsedPayload.success) {
    return Response.json({ error: describeFirstPayloadIssue(parsedPayload.error) }, { status: 400 });
  }
  const { website: _honeypot, ...storedPayload } = parsedPayload.data;
  const contactEmail = storedPayload.email.trim().slice(0, 255);

  const submissionId = crypto.randomUUID();
  await drizzle(publishedSiteWorkerEnv.DB)
    .insert(submissionsTable)
    .values({
      id: submissionId,
      siteId,
      formType,
      pagePath: pagePath ?? null,
      payload: storedPayload,
      contactEmail,
      userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
      referer: request.headers.get("referer")?.slice(0, 500) ?? null,
      ipHash: await hashVisitorIp(visitorIp, publishedSiteWorkerEnv.IP_HASH_SALT),
    });

  executionContext.waitUntil(
    sendFormNotificationEmail(publishedSiteWorkerEnv, formType, storedPayload, contactEmail).catch(
      (emailError: unknown) => console.error(`Form notification email failed for ${submissionId}`, emailError),
    ),
  );

  return Response.json({ ok: true, id: submissionId });
}

function describeFirstPayloadIssue(payloadError: z.ZodError): string {
  const firstIssue = payloadError.issues[0];
  if (!firstIssue) return "Invalid submission";
  return `${firstIssue.path.join(".") || "field"}: ${firstIssue.message}`;
}
