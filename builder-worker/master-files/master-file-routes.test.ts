import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(EDITOR, "editor");
});

afterAll(() => builderPlatform.dispose());

function saveMasterFile(filePath: string, content: string, memberEmail = ADMIN) {
  return builderPlatform.sendJsonAs(memberEmail, "PUT", `/api/builder/master-files/${filePath}`, { content });
}

async function readEmailSettings() {
  const response = await builderPlatform.requestAs(ADMIN, "/api/builder/master-files/_platform/email-config.json");
  return response.json();
}

describe("Master Files", () => {
  it("lists the shared site files and the email settings, for admins only", async () => {
    const response = await builderPlatform.requestAs(ADMIN, "/api/builder/master-files");
    const { items } = await response.json<{ items: { path: string; ext: string }[] }>();
    expect(items.map((item) => item.path)).toEqual([...Object.keys(SHARED_SITE_ASSET_FILES), "_platform/email-config.json"]);
    expect((await builderPlatform.requestAs(EDITOR, "/api/builder/master-files")).status).toBe(403);
  });

  it("shows the shared site files read-only", async () => {
    const response = await builderPlatform.requestAs(ADMIN, "/api/builder/master-files/shared-assets/styles.base.css");
    expect(response.headers.get("content-type")).toBe("text/css; charset=utf-8");
    // Not empty, as Vitest makes a stylesheet that vitest.config.ts doesn't load.
    const sharedStylesheet = SHARED_SITE_ASSET_FILES["shared-assets/styles.base.css"];
    expect(sharedStylesheet?.length).toBeGreaterThan(0);
    expect(await response.text()).toBe(sharedStylesheet);
    const saveResponse = await saveMasterFile("shared-assets/styles.base.css", "body {}");
    expect(saveResponse.status).toBe(423);
    expect(await saveResponse.json()).toMatchObject({ error: "site_locked" });
    expect((await builderPlatform.requestAs(ADMIN, "/api/builder/master-files/shared-assets/missing.css")).status).toBe(404);
  });

  it("starts the email settings empty and saves valid ones", async () => {
    expect(await readEmailSettings()).toEqual({ recipients: { bySite: {} } });

    const emailSettings = {
      fromEmail: "forms@example.org",
      recipients: { default: "office@example.org", bySite: { school: "head@school.example.org" } },
      subjects: { default: "[{siteName}] New {formType}", bySite: {} },
    };
    const response = await saveMasterFile("_platform/email-config.json", JSON.stringify(emailSettings));

    expect(await response.json()).toEqual({ ok: true });
    expect(await readEmailSettings()).toEqual(emailSettings);
  });

  it("refuses email settings that aren't valid, and keeps the saved ones", async () => {
    const savedSettings = await readEmailSettings();
    const notJson = await saveMasterFile("_platform/email-config.json", "{ recipients: ");
    expect(notJson.status).toBe(400);
    const badEmail = await saveMasterFile("_platform/email-config.json", JSON.stringify({ recipients: { default: "not-an-email" } }));
    expect(badEmail.status).toBe(400);
    expect((await badEmail.json<{ error: string }>()).error).toMatch(/^_platform\/email-config\.json: recipients\.default:/);
    expect(await readEmailSettings()).toEqual(savedSettings);
    expect((await saveMasterFile("_platform/apis.json", "{}")).status).toBe(404);
    expect((await saveMasterFile("_platform/email-config.json", "{}", EDITOR)).status).toBe(403);
  });
});
