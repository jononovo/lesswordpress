import { hc } from "hono/client";
import type { BuilderApi } from "../builder-worker/builder-worker-entry";

export const builderApiClient = hc<BuilderApi>("/");
