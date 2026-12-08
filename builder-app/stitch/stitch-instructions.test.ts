import { describe, expect, it } from "vitest";
import { stitchInstructions, type StitchConversation } from "./stitch-instructions";

const CONVERSATION: StitchConversation = {
  memberEmail: "editor@example.org",
  memberRole: "editor",
  siteId: "school",
  siteDisplayName: "Hillside School",
  siteLocked: false,
  versionId: "version-2",
};

const FILES = {
  filePaths: ["pages/index.html", "pages/team.html", "pages/news/welcome.md", "pages/news/open-day.md", "styles.css"],
  openFile: { path: "styles.css", text: "h1 { color: navy }" },
};

describe("Stitch's instructions", () => {
  it("fill the prompt in with the member, the site, its pages and the open file", () => {
    const instructions = stitchInstructions(CONVERSATION, FILES);
    expect(instructions).toContain("USER: editor@example.org (role: editor)");
    expect(instructions).toContain("SITE LOCK: unlocked.");
    expect(instructions).toContain("SITE: school (Hillside School)");
    expect(instructions).toContain("ACTIVE VERSION: version-2");
    expect(instructions).toContain("PATH: styles.css\n```css\nh1 { color: navy }\n```");
    expect(instructions).toContain("- pages/index.html\n- pages/team.html\n");
    expect(instructions).toContain("one .md per article (front-matter + body). 2 present.");
    expect(instructions).not.toMatch(/\{\{\w+\}\}/);
  });

  it("tell a locked site's Stitch to refuse writes, and say no file is open when none is", () => {
    const instructions = stitchInstructions({ ...CONVERSATION, siteLocked: true }, { ...FILES, openFile: null });
    expect(instructions).toContain("SITE LOCK: LOCKED.");
    expect(instructions).toContain("refuse other write attempts up front");
    expect(instructions).toContain("PATH: (none)");
  });

  it("note each tool the member's role withholds, and none when it withholds none", () => {
    expect(stitchInstructions(CONVERSATION, FILES)).toContain("Restrictions for this user:\n- You cannot create new files.");
    expect(stitchInstructions({ ...CONVERSATION, memberRole: "news-contributor" }, FILES)).not.toContain("Restrictions for this user");
  });
});
