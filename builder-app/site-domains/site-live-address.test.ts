import { describe, expect, it } from "vitest";
import { siteLiveAddress, siteWorkersDevAddress } from "./site-live-address";

describe("a site's addresses", () => {
  it("is its first domain when it has one", () => {
    expect(siteLiveAddress({ id: "codejika", domains: ["codejika.com", "www.codejika.com"] }, "owner")).toBe("https://codejika.com");
    expect(siteLiveAddress({ id: "codejika", domains: ["codejika.com"] }, null)).toBe("https://codejika.com");
  });

  it("is otherwise its Worker's workers.dev address", () => {
    expect(siteLiveAddress({ id: "codejika", domains: [] }, "owner")).toBe("https://lesswordpress-site-codejika.owner.workers.dev");
    expect(siteWorkersDevAddress("codejika", "owner")).toBe("https://lesswordpress-site-codejika.owner.workers.dev");
  });

  it("isn't known without the account's workers.dev subdomain", () => {
    expect(siteLiveAddress({ id: "codejika", domains: [] }, null)).toBeNull();
    expect(siteWorkersDevAddress("codejika", null)).toBeNull();
  });
});
