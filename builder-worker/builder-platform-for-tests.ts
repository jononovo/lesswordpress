import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import { applyDatabaseMigrations } from "../database/database-migrations-for-tests";
import { usersTable, type MemberRole } from "../database/users-table";
import builderApi from "./builder-worker-entry";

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
  const platformProxy = await getPlatformProxy<BuilderWorkerEnv>({ configPath: "wrangler.jsonc", envFiles: [], persist: false });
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

  return {
    builderWorkerEnv,
    database,
    async addMember(memberEmail: string, role: MemberRole) {
      await database.insert(usersTable).values({ email: memberEmail, role });
    },
    /** Calls the builder API as a member, signed in the way local development signs in. */
    requestAs(memberEmail: string, apiPath: string, requestInit?: RequestInit, envOverrides: Partial<BuilderWorkerEnv> = {}) {
      return builderApi.request(apiPath, requestInit, {
        ...builderWorkerEnv,
        LOCAL_DEVELOPMENT_MEMBER_EMAIL: memberEmail,
        ...envOverrides,
      });
    },
    dispose: () => platformProxy.dispose(),
  };
}

export type BuilderPlatformForTests = Awaited<ReturnType<typeof startBuilderPlatformForTests>>;
