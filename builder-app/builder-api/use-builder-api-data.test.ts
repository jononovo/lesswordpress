// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { DetailedError } from "hono/client";
import { afterEach, describe, expect, it } from "vitest";
import { useBuilderApiData } from "./use-builder-api-data";

afterEach(cleanup);

/** A load the test answers when it chooses. */
function pendingLoad<Data>() {
  let answer!: (data: Data) => void;
  let fail!: (loadFailure: unknown) => void;
  const answered = new Promise<Data>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { answered, answer, fail };
}

/** What Hono's `parseResponse` throws for a call the builder API refused. */
function refusedCall(statusCode: number, answerBody: unknown) {
  return new DetailedError(String(statusCode), { statusCode, detail: { data: answerBody } });
}

describe("loading a screen's data", () => {
  it("loads when the screen opens", async () => {
    const { result } = renderHook(() => useBuilderApiData(async () => ["first-site"], "sites"));
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data).toEqual(["first-site"]));
    expect(result.current.loadError).toBeUndefined();
  });

  it("shows a refusal's message, or else its error, as hosted does", async () => {
    const refusals = [
      { answerBody: { error: "forbidden", message: 'Your role (Editor) does not include the "members.manage" capability.' }, shown: 'Your role (Editor) does not include the "members.manage" capability.' },
      { answerBody: { error: "Site not found" }, shown: "Site not found" },
      { answerBody: "Bad gateway", shown: "Request failed (502)." },
    ];
    for (const { answerBody, shown } of refusals) {
      const statusCode = typeof answerBody === "string" ? 502 : 403;
      const { result } = renderHook(() => useBuilderApiData(() => Promise.reject(refusedCall(statusCode, answerBody)), "site"));
      await waitFor(() => expect(result.current.loadError).toBe(shown));
      expect(result.current.data).toBeUndefined();
    }
  });

  it("keeps the data while it reloads, and when a reload fails", async () => {
    const loads = [pendingLoad<string>(), pendingLoad<string>(), pendingLoad<string>()];
    let loadCount = 0;
    const { result } = renderHook(() => useBuilderApiData(() => loads[loadCount++]!.answered, "site"));
    await act(async () => loads[0]!.answer("before the change"));
    expect(result.current.data).toBe("before the change");

    let reloaded!: Promise<void>;
    act(() => {
      reloaded = result.current.reload();
    });
    expect(result.current.data).toBe("before the change");
    await act(async () => {
      loads[1]!.answer("after the change");
      await reloaded;
    });
    expect(result.current.data).toBe("after the change");

    act(() => {
      reloaded = result.current.reload();
    });
    await act(async () => {
      loads[2]!.fail(refusedCall(500, { error: "Something went wrong." }));
      await reloaded;
    });
    expect(result.current.data).toBe("after the change");
    expect(result.current.loadError).toBe("Something went wrong.");
  });

  it("loads again for a new key, keeping the last data meanwhile, and drops answers a newer load overtook", async () => {
    const loadsByKey = { "site-a": pendingLoad<string>(), "site-b": pendingLoad<string>() };
    const { result, rerender } = renderHook(({ siteId }: { siteId: keyof typeof loadsByKey }) => useBuilderApiData(() => loadsByKey[siteId].answered, siteId), {
      initialProps: { siteId: "site-a" },
    });
    rerender({ siteId: "site-b" });
    await act(async () => loadsByKey["site-a"].answer("site A"));
    expect(result.current.data).toBeUndefined();
    await act(async () => loadsByKey["site-b"].answer("site B"));
    expect(result.current.data).toBe("site B");

    rerender({ siteId: "site-a" });
    expect(result.current.data).toBe("site B");
    await waitFor(() => expect(result.current.data).toBe("site A"));
  });

  it("shows no other key's data once the load for a new key fails", async () => {
    const loadsByKey = { "site-a": pendingLoad<string>(), "missing-site": pendingLoad<string>() };
    const { result, rerender } = renderHook(({ siteId }: { siteId: keyof typeof loadsByKey }) => useBuilderApiData(() => loadsByKey[siteId].answered, siteId), {
      initialProps: { siteId: "site-a" },
    });
    await act(async () => loadsByKey["site-a"].answer("site A"));
    rerender({ siteId: "missing-site" });
    await act(async () => loadsByKey["missing-site"].fail(refusedCall(404, { error: "Site not found" })));
    expect(result.current.data).toBeUndefined();
    expect(result.current.loadError).toBe("Site not found");
  });
});
