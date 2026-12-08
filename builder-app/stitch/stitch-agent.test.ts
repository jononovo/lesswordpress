import { APICallError, simulateReadableStream, type LanguageModel, type UIMessageChunk } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { createStitchChatTransport, type StitchMessage, type StitchState } from "./stitch-agent";

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};

/** A stand-in model: it edits the heading's colour first, then says it's done. */
function modelThatEditsTheHeading() {
  const answers = [
    [
      { type: "tool-call", toolCallId: "call-1", toolName: "replaceInFile", input: JSON.stringify({ path: "styles.css", find: "red", replace: "navy" }) },
      { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_use" }, usage: USAGE },
    ],
    [
      { type: "text-start", id: "text-1" },
      { type: "text-delta", id: "text-1", delta: "Done. It's pending; click Save." },
      { type: "text-end", id: "text-1" },
      { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage: USAGE },
    ],
  ];
  return new MockLanguageModelV4({
    doStream: async () => ({ stream: simulateReadableStream({ chunks: answers.shift()! as never[] }) }),
  });
}

/** An admin asking Stitch to change the heading, with styles.css open; answers the chunks the chat would get, and the editor's edits. */
async function askStitch(model: LanguageModel) {
  const editFile = vi.fn();
  const stitchState: StitchState = {
    conversation: { memberEmail: "admin@example.org", memberRole: "admin", siteId: "school", siteDisplayName: "", siteLocked: false, versionId: "version-1" },
    fileAccess: {
      filePaths: ["styles.css"],
      openFile: { path: "styles.css", text: "h1 { color: red }" },
      readFileText: async () => "h1 { color: red }",
      canEditFile: () => true,
      canCreateFile: () => true,
      editFile,
      createFile: async () => undefined,
    },
  };
  const userMessage: StitchMessage = { id: "message-1", role: "user", parts: [{ type: "text", text: "Make the heading navy" }] };
  const transport = createStitchChatTransport(model, () => stitchState, new Map());
  const chunkStream = await transport.sendMessages({ chatId: "chat-1", messageId: undefined, messages: [userMessage], abortSignal: undefined, trigger: "submit-message" });
  const chunks: UIMessageChunk[] = [];
  for await (const chunk of chunkStream) chunks.push(chunk);
  return { chunks, editFile };
}

describe("Stitch's agent", () => {
  it("gives the model the open file and the role's tools, and its edits reach the editor", async () => {
    const model = modelThatEditsTheHeading();
    const { editFile } = await askStitch(model);

    expect(editFile).toHaveBeenCalledWith("styles.css", "h1 { color: navy }");
    const [firstCall] = model.doStreamCalls;
    expect(JSON.stringify(firstCall!.prompt[0])).toContain("h1 { color: red }");
    // An admin's Stitch doesn't get createFile, as hosted's default roles say.
    expect(firstCall!.tools?.map((offeredTool) => offeredTool.name).sort()).toEqual(["askChoice", "editFile", "readFile", "replaceInFile"]);
  });

  it("says so when the day's free Workers AI allowance is used", async () => {
    const quotaRefusal = new APICallError({ message: "Too Many Requests", url: "/api/builder/stitch", requestBodyValues: {}, statusCode: 429, isRetryable: false });
    const { chunks } = await askStitch(new MockLanguageModelV4({ doStream: () => Promise.reject(quotaRefusal) }));
    expect(chunks.filter((chunk) => chunk.type === "error")).toEqual([
      { type: "error", errorText: "Stitch has used today's free Workers AI allowance. It's back after midnight UTC." },
    ]);
  });
});
