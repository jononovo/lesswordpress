import { describe, expect, it } from "vitest";
import builderApi from "./builder-worker-entry";

describe("builder API", () => {
  it("answers the health check", async () => {
    const response = await builderApi.request("/api/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});
