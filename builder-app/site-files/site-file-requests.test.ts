import { afterEach, describe, expect, it, vi } from "vitest";
import { requestSiteFileContent } from "./site-file-requests";

afterEach(() => vi.unstubAllGlobals());

describe("site file contents by hash", () => {
  it("fetches a content once and keeps it, since a content never changes", async () => {
    const fetchContent = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetchContent);

    const firstRead = await requestSiteFileContent("a".repeat(64));
    const secondRead = await requestSiteFileContent("a".repeat(64));

    expect(firstRead).toEqual(new Uint8Array([1, 2, 3]));
    expect(secondRead).toBe(firstRead);
    expect(fetchContent).toHaveBeenCalledTimes(1);
    expect(String(fetchContent.mock.calls[0]![0])).toBe(`/api/builder/site-file-contents/${"a".repeat(64)}`);
  });

  it("fetches again after a refused read, and throws the refusal for the screen to show", async () => {
    const fetchContent = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ error: "Not found" }, { status: 404 }))
      .mockResolvedValueOnce(new Response(new Uint8Array([4, 5])));
    vi.stubGlobal("fetch", fetchContent);

    await expect(requestSiteFileContent("b".repeat(64))).rejects.toMatchObject({ statusCode: 404, detail: { data: { error: "Not found" } } });
    expect(await requestSiteFileContent("b".repeat(64))).toEqual(new Uint8Array([4, 5]));
    expect(fetchContent).toHaveBeenCalledTimes(2);
  });
});
