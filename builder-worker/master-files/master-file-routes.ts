import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import { publishedSiteFileContentType, publishedSiteFileExtension } from "../../site-publisher/published-site-file-content-types";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireAdminMember } from "../role-permissions/builder-route-gates";
import { emailSettingsSchema, formatEmailSettings, loadEmailSettings, saveEmailSettings } from "./email-settings";
import { EMAIL_SETTINGS_PATH } from "./email-settings-path";

const masterFileParamsSchema = z.object({ filePath: z.string().min(1).max(256) });

/**
 * `/api/builder/master-files`: the files every site shares, for admins,
 * as hosted LessWordPress's Master Files. The shared stylesheets and
 * scripts come with the code (`site-renderer/site-assets/`), so they are
 * read-only here; the email settings are the one file admins edit.
 */
export const masterFileRoutes = new Hono<BuilderWorkerContext>()
  .get("/", async (c) => {
    requireAdminMember(c.var.signedInMember);
    const textEncoder = new TextEncoder();
    const emailSettingsText = formatEmailSettings(await loadEmailSettings(c.env.SITE_FILES));
    return c.json({
      items: [...Object.entries(SHARED_SITE_ASSET_FILES), [EMAIL_SETTINGS_PATH, emailSettingsText] as const].map(([filePath, fileText]) => ({
        path: filePath,
        size: textEncoder.encode(fileText).byteLength,
        ext: publishedSiteFileExtension(filePath),
      })),
    });
  })
  .get("/:filePath{.+}", zValidator("param", masterFileParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    requireAdminMember(c.var.signedInMember);
    const { filePath } = c.req.valid("param");
    if (filePath === EMAIL_SETTINGS_PATH) {
      return c.body(formatEmailSettings(await loadEmailSettings(c.env.SITE_FILES)), 200, { "Content-Type": publishedSiteFileContentType(filePath) });
    }
    const sharedSiteFileText = SHARED_SITE_ASSET_FILES[filePath];
    if (sharedSiteFileText === undefined) refuseBuilderRequest(404, { error: "Not found" });
    return c.body(sharedSiteFileText, 200, { "Content-Type": publishedSiteFileContentType(filePath) });
  })
  // Saves the email settings after checking them, so a typo can't stop form emails. Everything else is read-only.
  .put(
    "/:filePath{.+}",
    zValidator("param", masterFileParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", z.object({ content: z.string().max(2 * 1024 * 1024) }), refuseInvalidBuilderRequest),
    async (c) => {
      requireAdminMember(c.var.signedInMember);
      const { filePath } = c.req.valid("param");
      if (SHARED_SITE_ASSET_FILES[filePath] !== undefined) {
        refuseBuilderRequest(423, {
          error: "site_locked",
          message: "Shared site files come with LessWordPress. Change them in site-renderer/site-assets/ in the code.",
        });
      }
      if (filePath !== EMAIL_SETTINGS_PATH) refuseBuilderRequest(404, { error: "Not found" });

      const emailSettings = emailSettingsSchema.safeParse(parseJsonOrUndefined(c.req.valid("json").content));
      if (!emailSettings.success) {
        const [firstIssue] = emailSettings.error.issues;
        // The file is the one the request named, and the builder app puts its path in front of a refused save.
        refuseBuilderRequest(400, { error: `${firstIssue?.path.join(".") || "file"}: ${firstIssue?.message ?? "Invalid"}` });
      }
      await saveEmailSettings(c.env.SITE_FILES, emailSettings.data);
      const database = drizzle(c.env.DB);
      await auditLogEntryStatement(database, {
        actorEmail: c.var.signedInMember.email,
        action: "master-file.save",
        siteId: null,
        target: EMAIL_SETTINGS_PATH,
        metadata: null,
      });
      return c.json({ ok: true });
    },
  );

function parseJsonOrUndefined(jsonText: string): unknown {
  try {
    return JSON.parse(jsonText);
  } catch {
    return undefined;
  }
}
