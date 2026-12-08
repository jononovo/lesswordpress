import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { ARTICLE_SLUG_MAX_LENGTH, isValidArticleSlug } from "../../site-renderer/news/article-slug";
import { NEWS_ARTICLES_FOLDER } from "../../site-renderer/news/news-articles";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireBuilderSite, requireWritableSite } from "../role-permissions/builder-route-gates";
import { storeSiteFileContent } from "../site-files/site-file-contents";
import { findSiteVersionFile, listSiteVersionFilesInFolder, saveSiteVersionFileStatement } from "../site-files/site-version-file-records";
import { countLiveVersionWriteStatements, editableVersion, findSiteWriteTarget } from "../site-versions/site-write-target";
import { siteRouteParamsSchema } from "../sites/site-ids";

const newArticleSchema = z.object({
  title: z.string().trim().min(1, "`title` is required."),
  slug: z
    .string()
    .trim()
    .refine(isValidArticleSlug, `Invalid slug. Use lowercase letters, numbers, and hyphens (max ${ARTICLE_SLUG_MAX_LENGTH} chars).`),
});

/**
 * `/api/builder/sites/:siteId/news`: the news articles, one markdown file
 * each in `pages/news/`. The list comes from the version's file list alone,
 * so it stays one database read however many articles there are; titles
 * and dates are in each file's front matter, which the builder app reads
 * with the site renderer.
 */
export const siteNewsRoutes = new Hono<BuilderWorkerContext>()
  .get("/:siteId/news", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const site = await requireBuilderSite(database, c.req.valid("param").siteId);
    const newsFiles = await listSiteVersionFilesInFolder(database, editableVersion(site), NEWS_ARTICLES_FOLDER);
    return c.json({
      items: newsFiles.flatMap((newsFile) => {
        const articleSlug = newsFile.filePath.slice(NEWS_ARTICLES_FOLDER.length + 1).replace(/\.md$/, "");
        if (!newsFile.filePath.endsWith(".md") || !isValidArticleSlug(articleSlug)) return [];
        return [{ slug: articleSlug, path: newsFile.filePath, size: newsFile.size, contentHash: newsFile.contentHash }];
      }),
    });
  })
  // A new article with starter front matter. It never replaces one; a locked site still takes new articles.
  .post(
    "/:siteId/news",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", newArticleSchema, refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { title, slug } = c.req.valid("json");
      const articlePath = `${NEWS_ARTICLES_FOLDER}/${slug}.md`;
      const site = await requireBuilderSite(database, c.req.valid("param").siteId);
      await requireWritableSite(database, c.var.signedInMember, site, { filePath: articlePath });
      if (await findSiteVersionFile(database, editableVersion(site), articlePath)) {
        refuseBuilderRequest(409, { error: "An article with that slug already exists." });
      }

      const starterArticle = new TextEncoder().encode(starterArticleText(title));
      const contentHash = await hashSiteFileContent(starterArticle);
      await storeSiteFileContent(c.env.SITE_FILES, contentHash, starterArticle);
      const writeTarget = await findSiteWriteTarget(database, site, c.var.signedInMember);
      await database.batch([
        auditLogEntryStatement(database, {
          actorEmail: c.var.signedInMember.email,
          action: "file.save",
          siteId: site.id,
          target: articlePath,
          metadata: { version: writeTarget.versionIds[0], bytes: starterArticle.byteLength, news: { create: true, slug } },
        }),
        ...writeTarget.versionIds.map((versionId) =>
          saveSiteVersionFileStatement(database, versionId, { filePath: articlePath, contentHash, size: starterArticle.byteLength }),
        ),
        ...countLiveVersionWriteStatements(database, site.id, writeTarget),
      ]);
      return c.json({ ok: true, slug, path: articlePath, draftVersion: writeTarget.draftVersion });
    },
  );

/** Hosted LessWordPress's starter article. `date` is quoted: YAML reads an unquoted YYYY-MM-DD as a date, not text. */
function starterArticleText(title: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return `---\ntitle: ${JSON.stringify(title)}\ndate: "${today}"\ndescription: ""\nthumbnail: ""\n---\n\nWrite your article here.\n`;
}
