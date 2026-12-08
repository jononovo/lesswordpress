import { describe, expect, it } from "vitest";
import { siteHasBeenPutOnline, siteLiveVersionIsOnline } from "./site-online-status";

describe("a site's online status", () => {
  it("is online when the version last put online was built from the live version's latest change", () => {
    expect(siteLiveVersionIsOnline({ liveVersionChangeCount: 4, onlineLiveVersionChangeCount: 4 })).toBe(true);
    expect(siteLiveVersionIsOnline({ liveVersionChangeCount: 5, onlineLiveVersionChangeCount: 4 })).toBe(false);
  });

  it("starts not online, and never put online", () => {
    expect(siteLiveVersionIsOnline({ liveVersionChangeCount: 0, onlineLiveVersionChangeCount: null })).toBe(false);
    expect(siteHasBeenPutOnline({ onlineLiveVersionChangeCount: null })).toBe(false);
    expect(siteHasBeenPutOnline({ onlineLiveVersionChangeCount: 0 })).toBe(true);
  });
});
