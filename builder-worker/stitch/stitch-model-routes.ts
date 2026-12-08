import { Hono } from "hono";
import { refuseBuilderRequest } from "../builder-route-refusal";
import type { BuilderWorkerContext } from "../builder-worker-context";

/** Stitch's Workers AI model: on the free plan, calls tools, and the cheapest that does. */
export const STITCH_WORKERS_AI_MODEL = "@cf/zai-org/glm-4.7-flash" satisfies keyof AiModels;

/** What the app's OpenAI-compatible provider posts: the model's input, and a model name that this replaces. */
type StitchWorkersAiRequest = AiModels[typeof STITCH_WORKERS_AI_MODEL]["inputs"] & { model?: string };

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

/** Which model answers Stitch: Anthropic's once the owner sets ANTHROPIC_API_KEY, else Workers AI. */
export type StitchModelProvider = "anthropic" | "workers-ai";

/**
 * `/api/builder/stitch`: Stitch's model calls, passed through. The agent and
 * its tools run in the builder app; these routes add the provider's
 * credentials and return the provider's stream unread, so no code of ours
 * runs on each streamed piece (a free-plan request has 10 ms of CPU, and
 * waiting on the network doesn't count).
 */
export const stitchModelRoutes = new Hono<BuilderWorkerContext>()
  .get("/", (c) => c.json({ modelProvider: (c.env.ANTHROPIC_API_KEY ? "anthropic" : "workers-ai") as StitchModelProvider }))
  // Where the AI SDK's OpenAI-compatible provider posts; the binding takes the same body, with its own model.
  .post("/workers-ai/chat/completions", async (c) => {
    const { model: _modelTheAppNamed, ...modelInput } = await c.req.json<StitchWorkersAiRequest>();
    return c.env.AI.run(STITCH_WORKERS_AI_MODEL, modelInput, { returnRawResponse: true });
  })
  // Where the AI SDK's Anthropic provider posts, with a stand-in key that the owner's replaces.
  .post("/anthropic/messages", async (c) => {
    const anthropicApiKey = c.env.ANTHROPIC_API_KEY;
    if (!anthropicApiKey) refuseBuilderRequest(404, { error: "Not found" });
    const anthropicBeta = c.req.header("anthropic-beta");
    const anthropicAnswer = await fetch(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": anthropicApiKey,
        "anthropic-version": c.req.header("anthropic-version") ?? "2023-06-01",
        ...(anthropicBeta && { "anthropic-beta": anthropicBeta }),
      },
      body: c.req.raw.body,
    });
    return new Response(anthropicAnswer.body, {
      status: anthropicAnswer.status,
      headers: { "content-type": anthropicAnswer.headers.get("content-type") ?? "application/json" },
    });
  });
