import { ROLE_PERMISSIONS, type AgentToolName } from "../../builder-worker/role-permissions/role-permissions";
import type { MemberRole } from "../../database/users-table";
import stitchSystemPrompt from "./stitch-system-prompt.md?raw";
import type { StitchFileAccess } from "./stitch-tools";

/** Who talks to Stitch, about which site. */
export interface StitchConversation {
  memberEmail: string;
  memberRole: MemberRole;
  siteId: string;
  siteDisplayName: string;
  siteLocked: boolean;
  /** The version the editor shows: the draft, or the live version. */
  versionId: string;
}

/** What the prompt says for each tool the member's role withholds, and what to do instead, as hosted says it. */
const WITHHELD_TOOL_NOTES: Record<AgentToolName, string> = {
  createFile:
    "- You cannot create new files. If a new file is needed, ask the user to create it from the file tree (left sidebar → New file), then continue editing.",
  editFile: "- You cannot edit files. Reads are still allowed.",
  replaceInFile: "- You cannot edit files via replace. Reads are still allowed.",
  readFile: "- You cannot read files via the readFile tool. Use the open file content provided in this prompt.",
  askChoice: "- You cannot ask the user multiple-choice questions.",
};

/** The code block's language for the open file, by its extension. */
const OPEN_FILE_LANGUAGES: Record<string, string> = { html: "html", htm: "html", css: "css", js: "javascript", mjs: "javascript", json: "json", md: "markdown", svg: "xml" };

/**
 * Stitch's instructions: the prompt in `stitch-system-prompt.md` with this
 * conversation's slots filled in, the site's pages and the open file
 * included, and a note for each tool the member's role withholds, as
 * hosted's server built them for each request.
 */
export function stitchInstructions(conversation: StitchConversation, { filePaths, openFile }: Pick<StitchFileAccess, "filePaths" | "openFile">): string {
  const { memberEmail, memberRole, siteId, siteDisplayName, siteLocked, versionId } = conversation;
  const pagePaths = filePaths.filter((filePath) => /^pages\/[^/]+\.html$/.test(filePath));
  const newsArticleCount = filePaths.filter((filePath) => /^pages\/news\/[^/]+\.md$/.test(filePath)).length;
  const slotValues: Record<string, string> = {
    userEmail: memberEmail,
    role: memberRole,
    lockState: siteLocked ? "LOCKED" : "unlocked",
    lockNote: siteLocked
      ? "- Because this site is currently locked, refuse other write attempts up front and tell the user they (or an admin/editor) can unlock it from the Lock toggle in the dashboard header."
      : "- If the user later locks the site, the same restrictions apply — surface the unlock instruction in that case.",
    siteLabel: siteDisplayName ? `${siteId} (${siteDisplayName})` : siteId,
    versionId,
    openFilePath: openFile?.path ?? "(none)",
    openFileLang: OPEN_FILE_LANGUAGES[openFile?.path.split(".").pop()?.toLowerCase() ?? ""] ?? "",
    openFileContent: openFile?.text || "(empty)",
    pagesList: pagePaths.length > 0 ? pagePaths.map((pagePath) => `- ${pagePath}`).join("\n") : "- (none)",
    newsArticlesSuffix: newsArticleCount > 0 ? ` ${newsArticleCount} present.` : "",
  };
  const filledPrompt = stitchSystemPrompt.replace(/\{\{(\w+)\}\}/g, (slot, slotName: string) => slotValues[slotName] ?? slot);
  const withheldTools = ROLE_PERMISSIONS[memberRole].agentRestrictions;
  if (withheldTools.length === 0) return filledPrompt;
  return `${filledPrompt}\nRestrictions for this user:\n${withheldTools.map((toolName) => WITHHELD_TOOL_NOTES[toolName]).join("\n")}\n`;
}
