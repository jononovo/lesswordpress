import { describe, expect, it } from "vitest";
import { siteLiveAddress, siteWorkersDevAddress } from "./site-live-address";

/** A site that has been put online. */
const ONLINE = { onlineLiveVersionChangeCount: 0 };

describe("a site's addresses", () => {
  it("is its first domain when it has one", () => {
    expect(siteLiveAddress({ id: "codejika", domains: ["codejika.com", "www.codejika.com"], ...ONLINE }, "owner")).toBe("https://codejika.com");
    expect(siteLiveAddress({ id: "codejika", domains: ["codejika.com"], ...ONLINE }, null)).toBe("https://codejika.com");
  });

  it("is otherwise its Worker's workers.dev address", () => {
    expect(siteLiveAddress({ id: "codejika", domains: [], ...ONLINE }, "owner")).toBe("https://lesswordpress-site-codejika.owner.workers.dev");
    expect(siteWorkersDevAddress({ id: "codejika", ...ONLINE }, "owner")).toBe("https://lesswordpress-site-codejika.owner.workers.dev");
  });

  it("isn't known without the account's workers.dev subdomain", () => {
    expect(siteLiveAddress({ id: "codejika", domains: [], ...ONLINE }, null)).toBeNull();
    expect(siteWorkersDevAddress({ id: "codejika", ...ONLINE }, null)).toBeNull();
  });

  it("leads nowhere until the site is first put online", () => {
    expect(siteLiveAddress({ id: "codejika", domains: ["codejika.com"], onlineLiveVersionChangeCount: null }, "owner")).toBeNull();
    expect(siteWorkersDevAddress({ id: "codejika", onlineLiveVersionChangeCount: null }, "owner")).toBeNull();
  });
});
