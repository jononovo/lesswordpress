/**
 * Front matter is read the way hosted LessWordPress reads it with
 * gray-matter: YAML between `---` lines, the body after the closing line.
 */
import { describe, expect, it } from "vitest";
import { readFrontMatter } from "./read-front-matter";

describe("front matter", () => {
  it("reads YAML front matter, unquoted dates as dates, and the body after it", () => {
    expect(readFrontMatter('---\ntitle: "Hello: world"\ndate: 2026-05-03\nat_site_root: true\n---\n\nBody\n')).toEqual({
      frontMatter: { title: "Hello: world", date: new Date("2026-05-03T00:00:00Z"), at_site_root: true },
      body: "\nBody\n",
    });
  });

  it("takes a file without front matter as all body", () => {
    expect(readFrontMatter("# Title\n\nBody\n")).toEqual({ frontMatter: {}, body: "# Title\n\nBody\n" });
    expect(readFrontMatter("----\ntitle: T\n----\n")).toEqual({ frontMatter: {}, body: "----\ntitle: T\n----\n" });
  });

  it("reads Windows line breaks, a byte order mark and a language after the opening line", () => {
    expect(readFrontMatter("﻿---\r\ntitle: T\r\n---\r\nBody")).toEqual({ frontMatter: { title: "T" }, body: "Body" });
    expect(readFrontMatter('---json\n{"title": "T"}\n---\nBody')).toEqual({ frontMatter: { title: "T" }, body: "Body" });
  });

  it("treats a block of comments as no front matter, and an unclosed one as all front matter", () => {
    expect(readFrontMatter("---\n# a comment\n---\nBody")).toEqual({ frontMatter: {}, body: "Body" });
    expect(readFrontMatter("---\ntitle: T\n")).toEqual({ frontMatter: { title: "T" }, body: "" });
  });

  it("refuses front matter it can't read, and front matter written as code", () => {
    expect(() => readFrontMatter("---\ntitle: [unclosed\n---\nBody")).toThrow();
    expect(() => readFrontMatter('---js\n{ title: "T" }\n---\nBody')).toThrow();
  });
});
