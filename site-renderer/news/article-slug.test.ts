/**
 * Article slugs: up to 100 characters, so WordPress-length post names keep
 * their addresses (two old codejika.com articles have 85 and 87).
 */
import { describe, expect, it } from "vitest";
import { ARTICLE_SLUG_MAX_LENGTH, isValidArticleSlug } from "./article-slug";

describe("article slugs", () => {
  it("allow names up to 100 characters", () => {
    expect(
      isValidArticleSlug("pan-african-ngo-offers-free-coding-training-to-young-women-aged-11-20-this-womens-month"),
    ).toBe(true);
    expect(isValidArticleSlug("a".repeat(ARTICLE_SLUG_MAX_LENGTH))).toBe(true);
    expect(isValidArticleSlug("a".repeat(ARTICLE_SLUG_MAX_LENGTH + 1))).toBe(false);
  });

  it("allow lowercase letters, digits and inner hyphens only", () => {
    expect(isValidArticleSlug("csw2021")).toBe(true);
    for (const slug of ["CSW2021", "-csw", "csw-", "c_sw", "news/csw", ""]) {
      expect(isValidArticleSlug(slug)).toBe(false);
    }
  });
});
