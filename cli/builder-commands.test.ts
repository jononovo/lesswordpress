import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connectBuilderApiClient } from "../builder-app/builder-api/builder-api-client";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-worker/builder-platform-for-tests";
import { BUILDER_FILE_COMMANDS } from "./builder-file-commands";
import { BUILDER_SITE_COMMANDS } from "./builder-site-commands";
import type { CliOptions } from "./cli-command";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const BUILDER_COMMANDS = { ...BUILDER_SITE_COMMANDS, ...BUILDER_FILE_COMMANDS };
const textDecoder = new TextDecoder();

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  // The CLI's requests go to the builder in this process, signed in as the admin,
  // with the Content-Length a request over the network carries.
  connectBuilderApiClient({
    builderAddress: "http://builder.test",
    fetch: async (requestTarget, requestInit) => {
      const cliRequest = new Request(requestTarget, requestInit);
      const requestBody = cliRequest.body ? await cliRequest.arrayBuffer() : undefined;
      const requestHeaders = new Headers(cliRequest.headers);
      if (requestBody) requestHeaders.set("content-length", String(requestBody.byteLength));
      const requestUrl = new URL(cliRequest.url);
      return builderPlatform.requestAs(ADMIN, requestUrl.pathname + requestUrl.search, { method: cliRequest.method, headers: requestHeaders, body: requestBody });
    },
  });
});

afterAll(() => builderPlatform.dispose());

/** Runs a builder command and answers what it printed. */
async function runCommand(commandName: keyof typeof BUILDER_COMMANDS, commandArguments: string[], cliOptions: CliOptions = {}) {
  const printed: string[] = [];
  const standardOutput = vi.spyOn(process.stdout, "write").mockImplementation((printedChunk) => {
    printed.push(typeof printedChunk === "string" ? printedChunk : textDecoder.decode(printedChunk));
    return true;
  });
  try {
    await BUILDER_COMMANDS[commandName]!.run(commandArguments, cliOptions);
  } finally {
    standardOutput.mockRestore();
  }
  return printed.join("");
}

describe("the CLI's builder commands", () => {
  it("make a site, change its files and add an article, as the member the CLI signs in as", async () => {
    expect(await runCommand("whoami", [])).toBe("Signed in as admin@example.org (admin)\n");
    expect(await runCommand("sites create", ["cli-site"], { name: "CLI site" })).toBe("Created cli-site.\n");
    expect(await runCommand("files edit", ["cli-site", "header.html"], { find: "New Site", replace: "CLI Site" })).toBe("Replaced 1 of 1 in header.html.\n");
    expect(await runCommand("files cat", ["cli-site", "header.html"])).toContain("CLI Site");
    expect(await runCommand("news create", ["cli-site", "Open Day!"], { body: "title: Open Day" })).toBe("Created pages/news/open-day.md.\n");

    const siteVersions = JSON.parse(await runCommand("versions list", ["cli-site"], { json: true }));
    expect(siteVersions.draftVersion).toEqual(expect.any(String));
    expect(await runCommand("files ls", ["cli-site", "pages/news"])).toContain("open-day.md");
  });

  it("refuse a file that isn't there, and an article that is", async () => {
    await expect(runCommand("files cat", ["cli-site", "nope.html"])).rejects.toThrow("There's no file at nope.html.");
    await expect(runCommand("news create", ["cli-site", "Open Day"], { body: "again" })).rejects.toThrow("pages/news/open-day.md already exists");
  });
});
