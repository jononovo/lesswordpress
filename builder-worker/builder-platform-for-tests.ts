import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import { applyDatabaseMigrations } from "../database/database-migrations-for-tests";
import { usersTable, type MemberRole } from "../database/users-table";
import { hashSiteFileContent } from "../site-publisher/site-file-content-hashes";
import builderApi from "./builder-worker-entry";
import { findBuilderSite, type BuilderSite } from "./sites/site-records";

/** Where `builderApi.request` sends requests in tests, so the builder app's own origin. */
const BUILDER_ORIGIN_FOR_TESTS = "http://localhost";

/** Every setting the builder reads, empty unless a test sets it, so a local .dev.vars can't change a test. */
const BUILDER_SETTINGS_FOR_TESTS = {
  ACCESS_TEAM_DOMAIN: "",
  ACCESS_APPLICATION_AUDIENCE: "",
  ACCESS_POLICY_ID: "",
  CLOUDFLARE_ACCOUNT_ID: "",
  CLOUDFLARE_API_TOKEN: "",
  LOCAL_DEVELOPMENT_MEMBER_EMAIL: "",
  IP_HASH_SALT: "test-ip-hash-salt",
  TURNSTILE_SITE_KEY: "",
  TURNSTILE_SECRET_KEY: "",
} satisfies Partial<BuilderWorkerEnv>;

/**
 * The builder's bindings for tests: a local D1 with every migration applied
 * and a local R2, both from wrangler.jsonc and gone when disposed.
 *
 * A deployed Worker hands a request body straight to R2, which works
 * because its length is known. Through wrangler's platform proxy a stream
 * has no known length, so here R2 reads a stream before storing it.
 */
export async function startBuilderPlatformForTests() {
  // Without remote bindings: Workers AI is one, and a test passes a stand-in for it.
  const platformProxy = await getPlatformProxy<BuilderWorkerEnv>({ configPath: "wrangler.jsonc", envFiles: [], persist: false, remoteBindings: false });
  await applyDatabaseMigrations(platformProxy.env.DB);
  const siteFiles = platformProxy.env.SITE_FILES;
  const siteFilesForTests = {
    head: (key: string) => siteFiles.head(key),
    get: (key: string) => siteFiles.get(key),
    put: async (key: string, value: ReadableStream | ArrayBuffer | ArrayBufferView | string | null | Blob, options?: R2PutOptions) =>
      siteFiles.put(key, value instanceof ReadableStream ? await new Response(value).arrayBuffer() : value, options),
  } as unknown as R2Bucket;
  const builderWorkerEnv: BuilderWorkerEnv = { ...platformProxy.env, ...BUILDER_SETTINGS_FOR_TESTS, SITE_FILES: siteFilesForTests };
  const database = drizzle(builderWorkerEnv.DB);

  /**
   * Calls the builder API as a member, signed in the way local development
   * signs in, from the builder's own origin as the builder app does.
   */
  function requestAs(memberEmail: string, apiPath: string, requestInit: RequestInit = {}, envOverrides: Partial<BuilderWorkerEnv> = {}) {
    const requestHeaders = new Headers(requestInit.headers);
    if (!requestHeaders.has("origin")) requestHeaders.set("origin", BUILDER_ORIGIN_FOR_TESTS);
    return builderApi.request(apiPath, { ...requestInit, headers: requestHeaders }, {
      ...builderWorkerEnv,
      LOCAL_DEVELOPMENT_MEMBER_EMAIL: memberEmail,
      ...envOverrides,
    });
  }

  return {
    builderWorkerEnv,
    database,
    requestAs,
    async addMember(memberEmail: string, role: MemberRole) {
      await database.insert(usersTable).values({ email: memberEmail, role });
    },
    /** Sends JSON to the builder API as a member. */
    sendJsonAs(memberEmail: string, method: string, apiPath: string, requestBody: unknown) {
      return requestAs(memberEmail, apiPath, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(requestBody),
      });
    },
    /** Sends a file's bytes as the builder app does: with its content hash and Content-Length. */
    async putFileAs(memberEmail: string, apiPath: string, fileContent: string | Uint8Array<ArrayBuffer>, extraHeaders: Record<string, string> = {}) {
      const fileBytes = typeof fileContent === "string" ? new TextEncoder().encode(fileContent) : fileContent;
      return requestAs(memberEmail, apiPath, {
        method: "PUT",
        headers: {
          "content-length": String(fileBytes.byteLength),
          "x-content-hash": await hashSiteFileContent(fileBytes),
          ...extraHeaders,
        },
        body: fileBytes,
      });
    },
    /** Creates a site from the template as a member, and answers its record. */
    async createSiteAs(memberEmail: string, siteId: string) {
      await requestAs(memberEmail, "/api/builder/sites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: siteId, displayName: `Site ${siteId}` }),
      });
      return findBuilderSiteForTests(siteId);
    },
    /** The site's record as it is now. */
    findSite: findBuilderSiteForTests,
    dispose: () => platformProxy.dispose(),
  };

  async function findBuilderSiteForTests(siteId: string): Promise<BuilderSite> {
    const site = await findBuilderSite(database, siteId);
    if (!site) throw new Error(`The test site ${siteId} doesn't exist`);
    return site;
  }
}

export type BuilderPlatformForTests = Awaited<ReturnType<typeof startBuilderPlatformForTests>>;
