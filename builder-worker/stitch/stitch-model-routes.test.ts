import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import { STITCH_WORKERS_AI_MODEL } from "./stitch-model-routes";

let builderPlatform: BuilderPlatformForTests;

const EDITOR = "editor@example.org";
const CHAT_REQUEST = { model: "named-by-the-app", messages: [{ role: "user", content: "Make the heading blue" }], stream: true };

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(EDITOR, "editor");
});

afterAll(() => builderPlatform.dispose());

afterEach(() => vi.restoreAllMocks());

function postChat(apiPath: string, headers: Record<string, string>, envOverrides: Parameters<BuilderPlatformForTests["requestAs"]>[3]) {
  return builderPlatform.requestAs(
    EDITOR,
    apiPath,
    { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(CHAT_REQUEST) },
    envOverrides,
  );
}

describe("Stitch's model relay", () => {
  it("names Workers AI as Stitch's model provider until an Anthropic key is set", async () => {
    const modelProviderWith = async (anthropicApiKey: string) =>
      (await builderPlatform.requestAs(EDITOR, "/api/builder/stitch", {}, { ANTHROPIC_API_KEY: anthropicApiKey })).json();
    expect(await modelProviderWith("")).toEqual({ modelProvider: "workers-ai" });
    expect(await modelProviderWith("sk-owner")).toEqual({ modelProvider: "anthropic" });
  });

  it("passes a chat to Workers AI with Stitch's model, and returns its stream as it comes", async () => {
    const modelCalls: unknown[][] = [];
    const workersAi = {
      run: async (...runArguments: unknown[]) => {
        modelCalls.push(runArguments);
        return new Response("data: {}\n\n", { headers: { "content-type": "text/event-stream" } });
      },
    } as unknown as Ai;

    const response = await postChat("/api/builder/stitch/workers-ai/chat/completions", {}, { AI: workersAi });

    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(await response.text()).toBe("data: {}\n\n");
    const { model: _modelTheAppNamed, ...modelInput } = CHAT_REQUEST;
    expect(modelCalls).toEqual([[STITCH_WORKERS_AI_MODEL, modelInput, { returnRawResponse: true }]]);
  });

  it("sends a chat on to Anthropic with the owner's key in place of the app's stand-in", async () => {
    const anthropicFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("event: message_stop\n\n", { headers: { "content-type": "text/event-stream" } }));

    const response = await postChat(
      "/api/builder/stitch/anthropic/messages",
      { "x-api-key": "stand-in", "anthropic-version": "2023-06-01" },
      { ANTHROPIC_API_KEY: "sk-owner" },
    );

    expect(await response.text()).toBe("event: message_stop\n\n");
    const [anthropicUrl, anthropicRequest] = anthropicFetch.mock.calls[0]!;
    expect(anthropicUrl).toBe("https://api.anthropic.com/v1/messages");
    expect(anthropicRequest?.headers).toEqual({ "content-type": "application/json", "x-api-key": "sk-owner", "anthropic-version": "2023-06-01" });
  });

  it("has no Anthropic route without the owner's key", async () => {
    const anthropicFetch = vi.spyOn(globalThis, "fetch");
    const response = await postChat("/api/builder/stitch/anthropic/messages", {}, { ANTHROPIC_API_KEY: "" });
    expect(response.status).toBe(404);
    expect(anthropicFetch).not.toHaveBeenCalled();
  });
});
