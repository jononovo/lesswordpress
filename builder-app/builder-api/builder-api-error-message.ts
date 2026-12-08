import { DetailedError } from "hono/client";
import type { BuilderRequestRefusal } from "../../builder-worker/builder-route-refusal";

/**
 * What a screen shows when a builder API call fails, as hosted LessWordPress
 * shows it: the refusal's `message`, or else its `error`. Hono's
 * `parseResponse` throws a refused call as a `DetailedError` holding the
 * answer; a call that got no answer throws fetch's own error.
 */
export function builderApiErrorMessage(callError: unknown): string {
  if (callError instanceof DetailedError) {
    const refusal = callError.detail?.data as Partial<BuilderRequestRefusal> | string | undefined;
    const refusalText = refusal && typeof refusal === "object" ? (refusal.message ?? refusal.error) : undefined;
    return refusalText ?? `Request failed (${callError.statusCode}).`;
  }
  return callError instanceof Error ? callError.message : String(callError);
}
