import { hc } from "hono/client";
import type { BuilderApi } from "../../builder-worker/builder-worker-entry";

/** The builder Worker's `/api/builder` routes, typed from its Hono app. Every screen calls the API through it. */
export const builderApiClient = hc<BuilderApi>("/").api.builder;
