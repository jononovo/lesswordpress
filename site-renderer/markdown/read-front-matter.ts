import jsYaml from "js-yaml";

/** A markdown file split into its front matter and its body. */
export interface MarkdownFileParts {
  /** The front matter's fields; empty when the file has none. */
  frontMatter: Record<string, unknown>;
  /** The markdown after the front matter. */
  body: string;
}

const OPENING_DELIMITER = "---";
const CLOSING_DELIMITER = "\n---";

/**
 * Splits a news article or markdown page into front matter and body, the
 * way hosted LessWordPress reads them with gray-matter 4 (which needs
 * Node's Buffer, so it can't run in the browser or in Workers):
 *
 * - front matter is the block between a first line of `---` and the next
 *   line that starts with `---`, YAML read by js-yaml 3, like gray-matter;
 * - a word after the opening `---` names the language: `yaml`/`yml`, or
 *   `json`. gray-matter would also evaluate `js`/`javascript` front matter
 *   as code; that is refused here;
 * - a block holding only `#` comments is no front matter;
 * - the body starts after the closing `---` and its line break.
 *
 * Throws when the front matter can't be read, like gray-matter.
 */
export function readFrontMatter(fileText: string): MarkdownFileParts {
  const text = fileText.startsWith("﻿") ? fileText.slice(1) : fileText;
  if (!text.startsWith(OPENING_DELIMITER) || text.charAt(OPENING_DELIMITER.length) === "-") {
    return { frontMatter: {}, body: text };
  }

  let rest = text.slice(OPENING_DELIMITER.length);
  const restLength = rest.length;
  const languageLine = rest.slice(0, rest.search(/\r?\n/));
  const language = languageLine.trim();
  if (language) rest = rest.slice(languageLine.length);

  let closingIndex = rest.indexOf(CLOSING_DELIMITER);
  if (closingIndex === -1) closingIndex = restLength;
  const block = rest.slice(0, closingIndex);
  const frontMatter = block.replace(/^\s*#[^\n]+/gm, "").trim() === "" ? {} : parseFrontMatterBlock(language, block);

  if (closingIndex === restLength) return { frontMatter, body: "" };
  let body = rest.slice(closingIndex + CLOSING_DELIMITER.length);
  if (body[0] === "\r") body = body.slice(1);
  if (body[0] === "\n") body = body.slice(1);
  return { frontMatter, body };
}

function parseFrontMatterBlock(language: string, block: string): Record<string, unknown> {
  const data = parseFrontMatterLanguage(language, block);
  return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
}

function parseFrontMatterLanguage(language: string, block: string): unknown {
  const name = language.toLowerCase();
  if (name === "" || name === "yaml" || name === "yml") return jsYaml.safeLoad(block);
  if (language === "json") return JSON.parse(block);
  throw new Error(`Front matter in "${language}" can't be read`);
}
