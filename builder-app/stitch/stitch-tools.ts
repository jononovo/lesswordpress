import { tool } from "ai";
import { z } from "zod";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { STITCH_REFERENCE_FILES } from "./stitch-reference-files";

/** The editor's files as Stitch reaches them. The panel hands the tools the editor's latest. */
export interface StitchFileAccess {
  filePaths: readonly string[];
  openFile: { path: string; text: string } | null;
  /** A file's text as the editor would show it: its unsaved edit, or what's saved. */
  readFileText: (filePath: string) => Promise<string>;
  canEditFile: (filePath: string) => boolean;
  canCreateFile: (filePath: string) => boolean;
  /** Puts the text in the file's unsaved edit, as typing would. */
  editFile: (filePath: string, fileText: string) => void;
  /** Saves a new file with the text, and opens it. */
  createFile: (filePath: string, fileText: string) => Promise<void>;
}

/** What a tool answers the model, as hosted's tools answer. */
type StitchToolResult = { ok: true; path: string; [detail: string]: unknown } | { ok: false; reason: string };

/** The longest file Stitch reads into the chat, as hosted limits it. */
const MAX_READ_FILE_CHARACTERS = 256 * 1024;

const UNSAVED_EDIT_MESSAGE =
  "Applied. The file now contains your change in the editor buffer. The user still needs to click Save for this to be permanent.";

/** A path as the model may write it, with a leading slash or spaces. */
function sitePathOf(requestedPath: string): string {
  return requestedPath.trim().replace(/^\/+/, "");
}

function countMatches(fileText: string, find: string): number {
  let matchCount = 0;
  for (let matchAt = fileText.indexOf(find); matchAt !== -1; matchAt = fileText.indexOf(find, matchAt + find.length)) matchCount++;
  return matchCount;
}

/**
 * Stitch's five tools, as hosted defines them. Edits go into the editor's
 * unsaved edits for the member to Save; createFile saves at once. askChoice
 * has no `execute`: the member answers it in the panel. `turnEdits` holds
 * the edits of the turn, so a second edit to a file builds on the first
 * before the editor has drawn it; the panel empties it for each message.
 */
export function stitchTools(currentFileAccess: () => StitchFileAccess, turnEdits: Map<string, string>) {
  async function readCurrentText(filePath: string): Promise<string> {
    return turnEdits.get(filePath) ?? STITCH_REFERENCE_FILES[filePath] ?? currentFileAccess().readFileText(filePath);
  }

  function editFileText(filePath: string, fileText: string): StitchToolResult {
    const fileAccess = currentFileAccess();
    if (Object.hasOwn(STITCH_REFERENCE_FILES, filePath)) return { ok: false, reason: `${filePath} is read-only.` };
    if (!fileAccess.filePaths.includes(filePath)) return { ok: false, reason: `There's no file at ${filePath}. Use createFile for a new file.` };
    if (!fileAccess.canEditFile(filePath)) return { ok: false, reason: `This user doesn't have permission to change ${filePath}.` };
    turnEdits.set(filePath, fileText);
    fileAccess.editFile(filePath, fileText);
    return { ok: true, path: filePath, message: UNSAVED_EDIT_MESSAGE };
  }

  return {
    readFile: tool({
      description:
        "Fetch the contents of any file the agent is allowed to read. Call this BEFORE editing a file that isn't currently open (you only have the open file in your context). Returns `{ ok, path, content }` or `{ ok: false, reason }`.",
      inputSchema: z.object({
        path: z
          .string()
          .min(1)
          .max(512)
          .describe(
            "Path of the file to read. Site files use site-relative paths (e.g. `pages/index.html`, `styles.css`). Read-only guides and shared files use theirs (e.g. `skills/SITE.md`, `docs/pages/modules/index.md`, `shared-assets/styles.base.css`).",
          ),
      }),
      execute: async ({ path: requestedPath }): Promise<StitchToolResult> => {
        const filePath = sitePathOf(requestedPath);
        let fileText: string;
        try {
          fileText = await readCurrentText(filePath);
        } catch (readFailure) {
          return { ok: false, reason: builderApiErrorMessage(readFailure) };
        }
        if (fileText.length > MAX_READ_FILE_CHARACTERS) {
          return {
            ok: false,
            reason: `File is ${fileText.length} characters — too large to load into chat (limit ${MAX_READ_FILE_CHARACTERS}). Ask the user to open it in the editor.`,
          };
        }
        return { ok: true, path: filePath, content: fileText };
      },
    }),

    editFile: tool({
      description:
        "Replace the entire contents of a file with new content. Use only for sweeping rewrites or restructures (>~30% of the file changes). For small targeted changes, prefer `replaceInFile`. Always send the FULL file body, not a diff. Your edit goes into the user's editor as an unsaved change for review; they click Save to keep it.",
      inputSchema: z.object({
        path: z
          .string()
          .min(1)
          .max(512)
          .describe("Path of the file to overwrite, relative to the site root (e.g. `pages/index.html`, `styles.css`). Read-only files are refused."),
        newContent: z.string().describe("The complete new contents for the file. Send the FULL file body, never a diff."),
      }),
      execute: async ({ path: requestedPath, newContent }) => editFileText(sitePathOf(requestedPath), newContent),
    }),

    replaceInFile: tool({
      description:
        "Make a small targeted edit by find-and-replace. PREFER THIS over `editFile` for any change touching less than ~30% of the file (changing a heading, swapping a colour, fixing a link). The `find` string must match exactly once in the file — if it matches 0 or >1 times the call returns an error and you should retry with a longer / more unique anchor. Your edit goes into the user's editor as an unsaved change for review.",
      inputSchema: z.object({
        path: z.string().min(1).max(512).describe("Path of the file to edit (site-relative)."),
        find: z
          .string()
          .min(1)
          .describe(
            "Exact text to find in the file. MUST appear exactly once — pick a long enough anchor (include surrounding context) so it is unambiguous. Do not include placeholders or regex; this is a literal string match.",
          ),
        replace: z.string().describe("Text that will replace the `find` match."),
      }),
      execute: async ({ path: requestedPath, find, replace }): Promise<StitchToolResult> => {
        const filePath = sitePathOf(requestedPath);
        let currentText: string;
        try {
          currentText = await readCurrentText(filePath);
        } catch (readFailure) {
          return { ok: false, reason: builderApiErrorMessage(readFailure) };
        }
        const matchCount = countMatches(currentText, find);
        if (matchCount === 0) {
          return {
            ok: false,
            reason: `\`find\` string not found in ${filePath}. Use \`readFile\` to inspect the current contents and pick an exact anchor that appears in the file.`,
          };
        }
        if (matchCount > 1) {
          return { ok: false, reason: `\`find\` matches ${matchCount} places in ${filePath}. Add more surrounding context so the anchor is unique.` };
        }
        const matchAt = currentText.indexOf(find);
        const editedText = currentText.slice(0, matchAt) + replace + currentText.slice(matchAt + find.length);
        return editFileText(filePath, editedText);
      },
    }),

    createFile: tool({
      description:
        "Create a new site file with initial content. Commits immediately and opens the new file in the user's editor for further edits. Use only when a new file is genuinely needed — if you're unsure of the path or the user's intent, use `askChoice` first.",
      inputSchema: z.object({
        path: z
          .string()
          .min(1)
          .max(512)
          .describe("Path of the new file (site-relative, e.g. `pages/about.html`). Must not already exist; use `editFile` or `replaceInFile` to modify existing files."),
        content: z.string().describe("Initial contents of the new file. May be empty."),
      }),
      execute: async ({ path: requestedPath, content }): Promise<StitchToolResult> => {
        const filePath = sitePathOf(requestedPath);
        const fileAccess = currentFileAccess();
        if (fileAccess.filePaths.includes(filePath) || Object.hasOwn(STITCH_REFERENCE_FILES, filePath)) {
          return { ok: false, reason: `${filePath} already exists. Use editFile or replaceInFile to modify it.` };
        }
        if (!fileAccess.canCreateFile(filePath)) return { ok: false, reason: `This user doesn't have permission to create ${filePath}.` };
        try {
          await fileAccess.createFile(filePath, content);
        } catch (createFailure) {
          return { ok: false, reason: builderApiErrorMessage(createFailure) };
        }
        return { ok: true, path: filePath };
      },
    }),

    askChoice: tool({
      description:
        "Ask the user a short question with 2 to 4 short options. Prefer this over asking in prose whenever the user's request leaves room for choice. The UI also shows a 'type your own' input below the buttons.",
      inputSchema: z.object({
        question: z.string().min(1).max(300).describe("A short question to ask the user."),
        options: z.array(z.string().min(1).max(80)).min(2).max(4).describe("2 to 4 short option strings the user can pick from."),
      }),
      outputSchema: z.string(),
    }),
  };
}

export type StitchTools = ReturnType<typeof stitchTools>;
