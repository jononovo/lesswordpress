import { SHARED_SITE_ASSET_FILES } from "../../site-renderer/site-assets/shared-site-assets";
import type { SiteFolder } from "../../site-renderer/site-folder";
import { publishedSiteFileContentType } from "../../site-publisher/published-site-file-content-types";
import { encodeSiteFileContentAsBase64 } from "../../site-publisher/site-file-content-base64";
import { publicSiteFilePathAt, resolvePageReference } from "./preview-addresses";

/** Elements whose `src` loads a file, and the other attributes that do. Links to files are followed when they're clicked instead. */
const FILE_ATTRIBUTES_BY_SELECTOR: [selector: string, attribute: string][] = [
  ["img[src], source[src], video[src], audio[src], track[src], embed[src], input[src], script[src]", "src"],
  ["link[href]", "href"],
  ["video[poster]", "poster"],
  ["object[data]", "data"],
  ["image[href]", "href"],
];

const CSS_URL_PATTERN = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi;
const CSS_IMPORT_PATTERN = /@import\s+(?:"([^"]*)"|'([^']*)')/gi;
const MODULE_SPECIFIER_PATTERN = /\b(from|import)(\s*\(?\s*)(["'])([^"'\n]+)\3/g;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
/** A site file's bytes stay the same object while its content is kept, so each file is encoded once, not on every redraw. */
const base64ByFileContent = new WeakMap<Uint8Array, string>();

/** A file the published site serves: one LessWordPress shares with every site (`shared-assets/…`), or one of the site's public files (`images/…`, `downloads/…`), by its path in the site. */
export interface ServedSiteFile {
  kind: "shared" | "public";
  filePath: string;
}

/** The address a page loads a served file from when the file isn't put in the page, such as the file's place in a download. */
export type FileAddressOutsidePage = (servedFile: ServedSiteFile) => string;

/**
 * Puts every file a preview page uses into the page itself. The preview's
 * frame is sandboxed away from the builder, so nothing it asked the
 * builder for would be the site's file. A file the published site serves,
 * from the site's public folders (`images/`, `downloads/`) or from
 * LessWordPress (`/shared-assets/`), becomes a data: URL typed by its path
 * as the published site types it. Stylesheets carry their `url()`s and
 * `@import`s, and module scripts their imports, the same way. Addresses on
 * other sites, such as Google Fonts, stay as they are.
 *
 * Given `fileAddressOutsidePage`, as the download's offline viewer gives
 * it, the page loads each served file from that address instead, all but
 * module scripts and their imports: a browser loads a module only from an
 * address it may fetch, which a file on the computer isn't.
 */
export async function inlinePreviewPageFiles(
  page: Document,
  pageAddress: string,
  siteFolder: SiteFolder,
  fileAddressOutsidePage?: FileAddressOutsidePage,
): Promise<void> {
  const fileInlining = previewFileInlining(siteFolder, fileAddressOutsidePage);
  const inlinings: Promise<void>[] = [];
  const inlineAttribute = (element: Element, attribute: string, inline: (attributeValue: string) => Promise<string | null>) => {
    inlinings.push(
      inline(element.getAttribute(attribute) ?? "").then((inlinedValue) => {
        if (inlinedValue !== null) element.setAttribute(attribute, inlinedValue);
      }),
    );
  };
  const inlineText = (element: Element, inline: (text: string) => Promise<string>) => {
    inlinings.push(
      inline(element.textContent ?? "").then((inlinedText) => {
        element.textContent = inlinedText;
      }),
    );
  };

  for (const [selector, attribute] of FILE_ATTRIBUTES_BY_SELECTOR) {
    for (const element of page.querySelectorAll(selector)) {
      const asModule = element.localName === "script" && element.getAttribute("type") === "module";
      inlineAttribute(element, attribute, (reference) => fileInlining.fileReferenceFor(reference, pageAddress, asModule));
    }
  }
  for (const element of page.querySelectorAll("img[srcset], source[srcset]")) {
    inlineAttribute(element, "srcset", (srcset) => inlineSrcset(srcset, (reference) => fileInlining.fileReferenceFor(reference, pageAddress)));
  }
  for (const element of page.querySelectorAll("[style]")) {
    inlineAttribute(element, "style", (styleText) => fileInlining.inlineCss(styleText, pageAddress));
  }
  for (const styleElement of page.querySelectorAll("style")) {
    inlineText(styleElement, (cssText) => fileInlining.inlineCss(cssText, pageAddress));
  }
  for (const moduleScript of page.querySelectorAll("script[type=module]:not([src])")) {
    inlineText(moduleScript, (scriptText) => fileInlining.inlineModuleImports(scriptText, pageAddress));
  }
  await Promise.all(inlinings);
}

/**
 * Inlining over one site folder. Each reference is inlined on its own;
 * `inliningSitePaths` are the stylesheets and modules it's inside, so one
 * that leads back to them keeps that reference instead of going round.
 */
function previewFileInlining(siteFolder: SiteFolder, fileAddressOutsidePage: FileAddressOutsidePage | undefined) {
  /** What the page refers to a file by instead: a data: URL with the file in it, or its address outside the page; null keeps the reference as it is. */
  async function fileReferenceFor(reference: string, baseAddress: string, asModule = false, inliningSitePaths: readonly string[] = []): Promise<string | null> {
    const fileReference = resolvePageReference(reference, baseAddress);
    if (!fileReference || !("sitePath" in fileReference) || inliningSitePaths.includes(fileReference.sitePath)) return null;
    const { sitePath } = fileReference;
    const servedFile = servedSiteFileAt(sitePath);
    if (!servedFile) return null;
    if (fileAddressOutsidePage && !asModule) return fileAddressOutsidePage(servedFile);
    const content = await readServedFileContent(siteFolder, servedFile);
    if (!content) return null;
    const contentType = publishedSiteFileContentType(servedFile.filePath);
    const fileInliningSitePaths = [...inliningSitePaths, sitePath];
    if (servedFile.filePath.endsWith(".css")) {
      return textDataUrl(contentType, await inlineCss(textOf(content), sitePath, fileInliningSitePaths));
    }
    if (asModule) return textDataUrl(contentType, await inlineModuleImports(textOf(content), sitePath, fileInliningSitePaths));
    return typeof content === "string" ? textDataUrl(contentType, content) : bytesDataUrl(contentType, content);
  }

  async function inlineCss(cssText: string, cssAddress: string, inliningSitePaths: readonly string[] = []): Promise<string> {
    const cssWithImports = await replaceAsync(cssText, CSS_IMPORT_PATTERN, async (cssImport, doubleQuoted, singleQuoted) => {
      const importedFileReference = await fileReferenceFor(doubleQuoted ?? singleQuoted ?? "", cssAddress, false, inliningSitePaths);
      return importedFileReference ? `@import url("${importedFileReference}")` : cssImport;
    });
    return replaceAsync(cssWithImports, CSS_URL_PATTERN, async (cssUrl, doubleQuoted, singleQuoted, unquoted) => {
      const urlFileReference = await fileReferenceFor(doubleQuoted ?? singleQuoted ?? unquoted ?? "", cssAddress, false, inliningSitePaths);
      return urlFileReference ? `url("${urlFileReference}")` : cssUrl;
    });
  }

  async function inlineModuleImports(scriptText: string, scriptAddress: string, inliningSitePaths: readonly string[] = []): Promise<string> {
    return replaceAsync(scriptText, MODULE_SPECIFIER_PATTERN, async (moduleImport, keyword, spacing, quote, specifier) => {
      const moduleDataUrl = await fileReferenceFor(specifier ?? "", scriptAddress, true, inliningSitePaths);
      return moduleDataUrl ? `${keyword}${spacing}${quote}${moduleDataUrl}${quote}` : moduleImport;
    });
  }

  return { fileReferenceFor, inlineCss, inlineModuleImports };
}

/** The file the published site serves at a path, if it serves one there: one LessWordPress shares with every site, or one of the site's public files. */
function servedSiteFileAt(sitePath: string): ServedSiteFile | null {
  const filePath = sitePath.slice(1);
  if (Object.hasOwn(SHARED_SITE_ASSET_FILES, filePath)) return { kind: "shared", filePath };
  const publicFilePath = publicSiteFilePathAt(sitePath);
  return publicFilePath ? { kind: "public", filePath: publicFilePath } : null;
}

/** A served file's content: a shared file's text, or a public file's bytes from the site folder, which may not have it. */
async function readServedFileContent(siteFolder: SiteFolder, servedFile: ServedSiteFile): Promise<Uint8Array | string | null> {
  return servedFile.kind === "shared" ? SHARED_SITE_ASSET_FILES[servedFile.filePath]! : siteFolder.readBinaryFile(servedFile.filePath);
}

/**
 * A `srcset` with each candidate's file inlined, read as the browser reads
 * it: a candidate's address runs to the next whitespace and its
 * descriptors to the next comma, so a data: URL keeps its own comma.
 */
async function inlineSrcset(srcset: string, inlineReference: (reference: string) => Promise<string | null>): Promise<string> {
  const candidates: { reference: string; descriptors: string }[] = [];
  let position = 0;
  while (position < srcset.length) {
    const candidateOffset = srcset.slice(position).search(/[^\s,]/);
    if (candidateOffset === -1) break;
    position += candidateOffset;
    const referenceLength = srcset.slice(position).search(/\s/);
    let reference = referenceLength === -1 ? srcset.slice(position) : srcset.slice(position, position + referenceLength);
    position += reference.length;
    let descriptors = "";
    if (reference.endsWith(",")) {
      reference = reference.replace(/,+$/, "");
    } else {
      const descriptorsEnd = srcset.indexOf(",", position);
      descriptors = srcset.slice(position, descriptorsEnd === -1 ? srcset.length : descriptorsEnd).trim();
      position = descriptorsEnd === -1 ? srcset.length : descriptorsEnd + 1;
    }
    candidates.push({ reference, descriptors });
  }
  const inlinedCandidates = await Promise.all(
    candidates.map(async ({ reference, descriptors }) => {
      const candidateAddress = (await inlineReference(reference)) ?? reference;
      return descriptors ? `${candidateAddress} ${descriptors}` : candidateAddress;
    }),
  );
  return inlinedCandidates.join(", ");
}

async function replaceAsync(
  text: string,
  pattern: RegExp,
  replaceMatch: (matchedText: string, ...matchGroups: (string | undefined)[]) => Promise<string>,
): Promise<string> {
  const replacements = await Promise.all([...text.matchAll(pattern)].map(([matchedText, ...matchGroups]) => replaceMatch(matchedText, ...matchGroups)));
  let replacementIndex = 0;
  return text.replace(pattern, () => replacements[replacementIndex++]!);
}

function textOf(content: Uint8Array | string): string {
  return typeof content === "string" ? content : textDecoder.decode(content);
}

function textDataUrl(contentType: string, text: string): string {
  return dataUrl(contentType, encodeSiteFileContentAsBase64(textEncoder.encode(text)));
}

function bytesDataUrl(contentType: string, content: Uint8Array): string {
  let base64 = base64ByFileContent.get(content);
  if (base64 === undefined) {
    base64 = encodeSiteFileContentAsBase64(content);
    base64ByFileContent.set(content, base64);
  }
  return dataUrl(contentType, base64);
}

// The type loses its spaces (`text/css;charset=utf-8`), which would end the address in a srcset.
function dataUrl(contentType: string, base64: string): string {
  return `data:${contentType.replace(/\s/g, "")};base64,${base64}`;
}
