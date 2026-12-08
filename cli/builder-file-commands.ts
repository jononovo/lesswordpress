import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { downloadSiteFileContent, moveSiteFile, requestSiteFileList, saveSiteFile } from "../builder-app/site-files/site-file-requests";
import { uploadSiteImage } from "../builder-app/site-images/site-image-requests";
import { publishedSiteFileContentType } from "../site-publisher/published-site-file-content-types";
import { articleSlugForTitle } from "../site-renderer/news/article-slug";
import { printAnswer, readStandardInput, type CliCommand } from "./cli-command";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** The site file at the path, in the version being edited. */
async function requireSiteFile(siteId: string, filePath: string) {
  const siteFile = (await requestSiteFileList(siteId)).find((listedFile) => listedFile.path === filePath);
  if (!siteFile) throw new Error(`There's no file at ${filePath}.`);
  return siteFile;
}

/**
 * Hosted's `files`, `news create` and `images upload` commands, against the
 * builder's API. Changes go where the member's go: the draft, or the live
 * version for members who can't publish.
 */
export const BUILDER_FILE_COMMANDS: Record<string, CliCommand> = {
  "files ls": {
    usage: "files ls <site> [folder]",
    summary: "List the folders and files in a folder of the site.",
    requiredArgumentCount: 1,
    run: async ([siteId, folderPath = ""], cliOptions) => {
      const folderPrefix = folderPath.replace(/^\/+|\/+$/g, "") ? `${folderPath.replace(/^\/+|\/+$/g, "")}/` : "";
      const filesBelow = (await requestSiteFileList(siteId!)).filter((siteFile) => siteFile.path.startsWith(folderPrefix));
      const pathsBelow = filesBelow.map((siteFile) => siteFile.path.slice(folderPrefix.length));
      const folders = [...new Set(pathsBelow.filter((pathBelow) => pathBelow.includes("/")).map((pathBelow) => pathBelow.split("/")[0]!))].sort();
      const files = filesBelow.filter((siteFile) => !siteFile.path.slice(folderPrefix.length).includes("/")).map(({ path, size }) => ({ path, size }));
      const listing = [...folders.map((folder) => `${folder}/`), ...files.map((file) => `${file.path.slice(folderPrefix.length)}  ${file.size} B`)];
      printAnswer(cliOptions, { folders, files }, listing.join("\n"));
    },
  },
  "files cat": {
    usage: "files cat <site> <path>",
    summary: "Print a file's content.",
    requiredArgumentCount: 2,
    run: async ([siteId, filePath]) => {
      const siteFile = await requireSiteFile(siteId!, filePath!);
      process.stdout.write(await downloadSiteFileContent(siteFile.contentHash));
    },
  },
  "files write": {
    usage: "files write <site> <path>",
    summary: "Save what's piped in as the file: … < page.html",
    requiredArgumentCount: 2,
    run: async ([siteId, filePath], cliOptions) => {
      const fileContent = await readStandardInput();
      await saveSiteFile(siteId!, filePath!, fileContent);
      printAnswer(cliOptions, { path: filePath, bytes: fileContent.byteLength }, `Saved ${filePath} (${fileContent.byteLength} bytes).`);
    },
  },
  "files edit": {
    usage: "files edit <site> <path> --find <text> --replace <text> [--all]",
    summary: "Replace text in a file: the first match, or every one with --all.",
    requiredArgumentCount: 2,
    run: async ([siteId, filePath], cliOptions) => {
      const { find, replace } = cliOptions;
      if (find === undefined || replace === undefined) throw new Error("files edit needs --find and --replace.");
      const siteFile = await requireSiteFile(siteId!, filePath!);
      const fileText = textDecoder.decode(await downloadSiteFileContent(siteFile.contentHash));
      const matchCount = fileText.split(find).length - 1;
      if (matchCount === 0) throw new Error(`The --find text isn't in ${filePath}.`);
      const editedText = cliOptions.all ? fileText.split(find).join(replace) : fileText.replace(find, () => replace);
      await saveSiteFile(siteId!, filePath!, textEncoder.encode(editedText));
      const replacedCount = cliOptions.all ? matchCount : 1;
      printAnswer(cliOptions, { path: filePath, replaced: replacedCount, matches: matchCount }, `Replaced ${replacedCount} of ${matchCount} in ${filePath}.`);
    },
  },
  "files mv": {
    usage: "files mv <site> <path> <new path>",
    summary: "Move or rename a file.",
    requiredArgumentCount: 3,
    run: async ([siteId, filePath, newPath], cliOptions) => {
      await moveSiteFile(siteId!, filePath!, newPath!);
      printAnswer(cliOptions, { path: newPath, movedFrom: filePath }, `Moved ${filePath} to ${newPath}.`);
    },
  },
  "news create": {
    usage: "news create <site> <title> [--body <markdown>]",
    summary: "Save a new article at pages/news/<slug>.md, its slug from the title; without --body, what's piped in.",
    requiredArgumentCount: 2,
    run: async ([siteId, articleTitle], cliOptions) => {
      const articleSlug = articleSlugForTitle(articleTitle!);
      if (!articleSlug) throw new Error(`"${articleTitle}" gives no slug: use letters or digits in the title.`);
      const articlePath = `pages/news/${articleSlug}.md`;
      if ((await requestSiteFileList(siteId!)).some((siteFile) => siteFile.path === articlePath)) {
        throw new Error(`${articlePath} already exists. Change it with files edit.`);
      }
      const articleContent = cliOptions.body !== undefined ? textEncoder.encode(cliOptions.body) : await readStandardInput();
      if (!textDecoder.decode(articleContent).trim()) throw new Error("The article is empty. Pass --body or pipe it in.");
      await saveSiteFile(siteId!, articlePath, articleContent);
      printAnswer(cliOptions, { path: articlePath, slug: articleSlug, bytes: articleContent.byteLength }, `Created ${articlePath}.`);
    },
  },
  "images upload": {
    usage: "images upload <site> <image file>",
    summary: "Upload an image into the site's images/ folder; a locked site allows it.",
    requiredArgumentCount: 2,
    run: async ([siteId, imageFilePath], cliOptions) => {
      const imageName = basename(imageFilePath!);
      const imageContent = new Uint8Array(await readFile(imageFilePath!));
      await uploadSiteImage(siteId!, imageName, imageContent, publishedSiteFileContentType(imageName));
      printAnswer(cliOptions, { path: `images/${imageName}`, bytes: imageContent.byteLength }, `Uploaded images/${imageName}.`);
    },
  },
};
