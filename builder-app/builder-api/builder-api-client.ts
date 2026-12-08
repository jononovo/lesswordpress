import { hc } from "hono/client";
import type { BuilderApi } from "../../builder-worker/builder-worker-entry";

/** Where requests go: the builder's address, and for the CLI its sign-in headers and, in tests, an in-process fetch. */
interface BuilderApiConnection {
  builderAddress: string;
  requestHeaders?: Record<string, string>;
  fetch?: typeof fetch;
}

function createBuilderApiClient({ builderAddress, requestHeaders, fetch }: BuilderApiConnection) {
  return hc<BuilderApi>(builderAddress, { headers: requestHeaders, fetch }).api.builder;
}

/**
 * The builder Worker's `/api/builder` routes, typed from its Hono app. Every
 * screen calls the API through it, on the page's own origin. The CLI
 * connects it to a builder first, then runs the same request code.
 */
export let builderApiClient = createBuilderApiClient({ builderAddress: "/" });

export function connectBuilderApiClient(builderApiConnection: BuilderApiConnection): void {
  builderApiClient = createBuilderApiClient(builderApiConnection);
}
