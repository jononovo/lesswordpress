import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, DirectChatTransport, RetryError, ToolLoopAgent, type InferAgentUIMessage, type LanguageModel } from "ai";
import { AGENT_TOOL_NAMES, ROLE_PERMISSIONS } from "../../builder-worker/role-permissions/role-permissions";
import type { StitchModelProvider } from "../../builder-worker/stitch/stitch-model-routes";
import { stitchInstructions, type StitchConversation } from "./stitch-instructions";
import { stitchTools, type StitchFileAccess } from "./stitch-tools";

/** The Claude model Stitch uses with the owner's Anthropic key: the current version of hosted's. */
const STITCH_ANTHROPIC_MODEL = "claude-sonnet-5-5";

/** Enough for a whole-file edit. Some Workers AI models stop at 256 tokens unless told more. */
const STITCH_MAX_OUTPUT_TOKENS = 8192;

/** The builder's relay sets the model and the key; the providers still need a name and a key to send. */
const SET_BY_THE_BUILDER = "set-by-the-builder";

/** Stitch's model, reached through the builder's relay (`/api/builder/stitch`), which adds the credentials. */
export function stitchModel(modelProvider: StitchModelProvider): LanguageModel {
  const relayAddress = `${window.location.origin}/api/builder/stitch`;
  if (modelProvider === "anthropic") {
    return createAnthropic({ baseURL: `${relayAddress}/anthropic`, apiKey: SET_BY_THE_BUILDER })(STITCH_ANTHROPIC_MODEL);
  }
  return createOpenAICompatible({ name: "workers-ai", baseURL: `${relayAddress}/workers-ai` })(SET_BY_THE_BUILDER);
}

/** The conversation and the editor's files as they are now, which each call to the agent reads. */
export interface StitchState {
  conversation: StitchConversation;
  fileAccess: StitchFileAccess;
}

function createStitchAgent(model: LanguageModel, currentState: () => StitchState, turnEdits: Map<string, string>) {
  return new ToolLoopAgent({
    model,
    tools: stitchTools(() => currentState().fileAccess, turnEdits),
    maxOutputTokens: STITCH_MAX_OUTPUT_TOKENS,
    // One at a time, so two edits to one file in a step apply in order.
    toolCallConcurrency: 1,
    // Each call sees the open file as it is now, and the tools the member's role allows.
    prepareCall: (callSettings) => {
      const { conversation, fileAccess } = currentState();
      const withheldTools = ROLE_PERMISSIONS[conversation.memberRole].agentRestrictions;
      return {
        ...callSettings,
        instructions: stitchInstructions(conversation, fileAccess),
        activeTools: AGENT_TOOL_NAMES.filter((toolName) => !withheldTools.includes(toolName)),
      };
    },
  });
}

export type StitchMessage = InferAgentUIMessage<ReturnType<typeof createStitchAgent>>;

/** What the chat shows when a turn fails: the model's reason, or that the day's free Workers AI Neurons are used (429, after retries). */
function stitchErrorMessage(turnFailure: unknown): string {
  const modelFailure = RetryError.isInstance(turnFailure) ? turnFailure.lastError : turnFailure;
  if (APICallError.isInstance(modelFailure) && modelFailure.statusCode === 429) {
    return "Stitch has used today's free Workers AI allowance. It's back after midnight UTC.";
  }
  return modelFailure instanceof Error ? modelFailure.message : String(modelFailure);
}

/** The chat's way to Stitch: the agent runs here in the browser, and only its model calls leave it. */
export function createStitchChatTransport(model: LanguageModel, currentState: () => StitchState, turnEdits: Map<string, string>) {
  return new DirectChatTransport({ agent: createStitchAgent(model, currentState, turnEdits), onError: stitchErrorMessage });
}
