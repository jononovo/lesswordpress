import type { Element, ElementContent, Root, RootContent } from "hast";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

/**
 * A site's markdown (news article bodies and markdown pages) as HTML, the
 * same as hosted LessWordPress draws it with react-markdown and remark-gfm
 * (tables, footnotes, strikethrough, task lists):
 *
 * - raw HTML in the markdown is shown as text, not rendered;
 * - link and image addresses other than http(s), mailto, irc(s), xmpp and
 *   relative ones are emptied;
 * - an image becomes a `figure.news-image` with its `alt` as the caption,
 *   sized and aligned by hints in its title: `![alt](src "size=large align=right")`;
 * - a blockquote gets the `news-callout` class, so sites can style call-outs.
 */
const siteMarkdownProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(drawSiteMarkdownElements)
  .use(rehypeStringify);

export function renderSiteMarkdown(markdown: string): string {
  const html = String(siteMarkdownProcessor.processSync(markdown));
  return `<div class="news-article-body prose prose-neutral max-w-none">${html}</div>`;
}

type ImageSize = "small" | "medium" | "large";
type ImageAlign = "left" | "center" | "right";

const IMAGE_SIZE_CLASSES: Record<ImageSize, string[]> = {
  small: ["max-w-xs"],
  medium: ["max-w-md"],
  large: ["w-full"],
};
const IMAGE_ALIGN_CLASSES: Record<ImageAlign, string[]> = {
  left: ["float-left", "mr-4", "mb-2"],
  center: ["mx-auto", "my-4"],
  right: ["float-right", "ml-4", "mb-2"],
};
const CALLOUT_CLASSES = ["news-callout", "my-4", "border-l-4", "border-neutral-300", "bg-neutral-50", "px-4", "py-2", "italic"];

/** Elements whose whitespace-only text react-markdown leaves out. */
const TABLE_ELEMENTS = new Set(["table", "tbody", "thead", "tfoot", "tr"]);

/** Protocols a link or image address may have; react-markdown empties the rest. */
const SAFE_URL_PROTOCOL = /^(https?|ircs?|mailto|xmpp)$/i;

function drawSiteMarkdownElements() {
  return (tree: Root) => {
    drawChildren(tree);
  };
}

function drawChildren(parent: Root | Element): void {
  const inTableElement = parent.type === "element" && TABLE_ELEMENTS.has(parent.tagName);
  const children: RootContent[] = [];
  for (const child of parent.children) {
    if (child.type === "raw") {
      children.push({ type: "text", value: child.value });
    } else if (child.type === "text" && inTableElement && /^[ \t\n\f\r]*$/.test(child.value)) {
      continue;
    } else if (child.type === "element") {
      drawChildren(child);
      children.push(drawElement(child));
    } else {
      children.push(child);
    }
  }
  parent.children = children as ElementContent[];
}

function drawElement(element: Element): Element {
  const { properties } = element;
  if (element.tagName === "a" && typeof properties.href === "string") properties.href = safeUrl(properties.href);
  if (element.tagName === "img") return imageFigure(element);
  if (element.tagName === "blockquote") return { ...element, properties: { className: CALLOUT_CLASSES } };
  if ((element.tagName === "td" || element.tagName === "th") && properties.align) {
    properties.style = `text-align:${String(properties.align)}`;
    delete properties.align;
  }
  for (const [name, value] of Object.entries(properties)) {
    if (value === true && /^data[A-Z]/.test(name)) properties[name] = "true";
  }
  return element;
}

/** An image as a figure: sized and aligned by its title's hints, captioned by its `alt`. */
function imageFigure(image: Element): Element {
  const src = safeUrl(String(image.properties.src ?? ""));
  const alt = typeof image.properties.alt === "string" ? image.properties.alt : "";
  const { size, align } = imageHints(typeof image.properties.title === "string" ? image.properties.title : undefined);
  const figureContent: ElementContent[] = [
    {
      type: "element",
      tagName: "img",
      properties: { ...(src ? { src } : {}), alt, className: ["block", "h-auto", "w-full", "rounded"] },
      children: [],
    },
  ];
  if (alt) {
    figureContent.push({
      type: "element",
      tagName: "figcaption",
      properties: { className: ["news-image-caption", "mt-1", "text-center", "text-sm", "text-neutral-600"] },
      children: [{ type: "text", value: alt }],
    });
  }
  return {
    type: "element",
    tagName: "figure",
    properties: { className: ["news-image", "clear-both", ...IMAGE_ALIGN_CLASSES[align], ...IMAGE_SIZE_CLASSES[size]] },
    children: figureContent,
  };
}

/**
 * The size and alignment hints in an image's title, `size=large align=right`.
 * Anything else is left out, so authors get the defaults (medium, centred)
 * instead of a broken layout.
 */
function imageHints(title: string | undefined): { size: ImageSize; align: ImageAlign } {
  const hints: { size: ImageSize; align: ImageAlign } = { size: "medium", align: "center" };
  if (!title) return hints;
  for (const part of title.split(/\s+/)) {
    const [rawKey, rawValue] = part.split("=");
    const key = rawKey?.trim();
    const value = rawValue?.trim();
    if (!key || !value) continue;
    if (key === "size" && (value === "small" || value === "medium" || value === "large")) hints.size = value;
    else if (key === "align" && (value === "left" || value === "center" || value === "right")) hints.align = value;
  }
  return hints;
}

/** The address, or empty when its protocol isn't one a site link may have. */
function safeUrl(url: string): string {
  const colon = url.indexOf(":");
  const questionMark = url.indexOf("?");
  const numberSign = url.indexOf("#");
  const slash = url.indexOf("/");
  if (
    colon === -1 ||
    (slash !== -1 && colon > slash) ||
    (questionMark !== -1 && colon > questionMark) ||
    (numberSign !== -1 && colon > numberSign) ||
    SAFE_URL_PROTOCOL.test(url.slice(0, colon))
  ) {
    return url;
  }
  return "";
}
