import { parse, type HTMLElement, type Node } from "node-html-parser";
import { escapeHtml } from "../html-writing";
import { getSiteModule } from "../modules/site-modules";
import type { SiteToRender } from "../site-config";
import { wrapInSiteCarousel } from "./site-carousel";
import { SITE_SECTIONS_FOLDER, readSiteHtmlPart } from "./site-html-parts";

/** Site-owned HTML, parsed. */
export interface ParsedSiteHtml {
  root: HTMLElement;
  /** The `<body>`, or the whole HTML when it is a fragment. */
  body: HTMLElement;
  /** From `<title>`, if any. */
  title: string | null;
  /** From `<meta name="description">`, if any. */
  description: string | null;
}

/** Where a piece of site HTML is drawn. */
export interface SiteHtmlRenderContext {
  site: SiteToRender;
  /** The page being drawn (`index`, `schools`, `news/<slug>`), `_header` or `_footer`; modules receive it. */
  pagePath: string;
  /**
   * HTML that replaces a slot marker, `<div data-slot="<name>">`, by name:
   * the page's parts in a page template, the article body in the article
   * template.
   */
  slots?: Record<string, string>;
  /** Set while drawing a site section, which can't place another section. */
  inSiteSection?: boolean;
}

export function parseSiteHtml(html: string): ParsedSiteHtml {
  const root = parse(html, { comment: false });
  return {
    root,
    body: root.querySelector("body") ?? root,
    title: root.querySelector("title")?.text?.trim() || null,
    description: root.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
  };
}

/**
 * Site-owned HTML (a page template, the article template, `header.html` or
 * `footer.html`) drawn as plain HTML, see `renderSiteNodes`.
 */
export async function renderSiteHtml(
  site: SiteToRender,
  html: string,
  pagePath: string,
  slots?: Record<string, string>,
): Promise<string> {
  return renderSiteNodes(parseSiteHtml(html).body.childNodes, { site, pagePath, slots });
}

/**
 * Parsed site HTML drawn as written, without comments, except for the
 * renderer's markers:
 *
 * - `<div data-slot="<name>">` becomes `slots[name]`, or its own content
 *   when nothing fills it (a template's default, such as a banner photo);
 * - `<div data-section="<name>">` becomes the site's `sections/<name>.html`;
 * - `<div data-module="<id>">` becomes the module (`modules/site-modules.ts`),
 *   or a visible warning when there is no such module;
 * - an element marked `data-carousel` gets the carousel's arrows.
 */
export async function renderSiteNodes(nodes: Node[], context: SiteHtmlRenderContext): Promise<string> {
  let html = "";
  for (const node of nodes) html += await renderSiteNode(node, context);
  return html;
}

async function renderSiteNode(node: Node, context: SiteHtmlRenderContext): Promise<string> {
  const element = node as HTMLElement;
  if (!element.tagName) return escapeHtml(node.text);
  const tag = element.tagName.toLowerCase();

  if (tag === "div" && element.getAttribute("data-slot")) {
    return context.slots?.[element.getAttribute("data-slot")!] ?? renderSiteNodes(element.childNodes, context);
  }
  if (tag === "div" && element.getAttribute("data-section")) {
    return renderSiteSection(element.getAttribute("data-section")!, context);
  }
  if (tag === "div" && element.getAttribute("data-module")) {
    return renderModuleMarker(element, context);
  }

  const startTag = `<${tag}${renderAttributes(element)}>`;
  if (VOID_TAGS.has(tag)) return startTag;
  const content = RAW_TEXT_TAGS.has(tag)
    ? element.childNodes.map((child) => child.rawText).join("")
    : await renderSiteNodes(element.childNodes, context);
  const elementHtml = `${startTag}${content}</${tag}>`;
  return element.hasAttribute("data-carousel") ? wrapInSiteCarousel(elementHtml) : elementHtml;
}

/**
 * A site section: a part of a page the site writes once, in
 * `sections/<name>.html`, and places on any page, page template, header or
 * footer with `<div data-section="<name>">`. A section can't place another
 * section. A missing section shows a visible warning, like an unknown module.
 */
async function renderSiteSection(name: string, context: SiteHtmlRenderContext): Promise<string> {
  const html = context.inSiteSection ? null : await readSiteHtmlPart(context.site, SITE_SECTIONS_FOLDER, name);
  if (html === null) {
    const warning = context.inSiteSection ? "A section can't place another section: " : "Unknown section: ";
    return (
      `<div class="site-section-missing" data-section="${escapeHtml(name)}" role="alert">` +
      `${escapeHtml(warning)}<code>${escapeHtml(name)}</code></div>`
    );
  }
  const { body } = parseSiteHtml(html);
  return renderSiteNodes(body.childNodes, { ...context, inSiteSection: true });
}

async function renderModuleMarker(marker: HTMLElement, context: SiteHtmlRenderContext): Promise<string> {
  const moduleId = marker.getAttribute("data-module")!;
  const siteModule = getSiteModule(moduleId);
  if (!siteModule) {
    return (
      `<div class="site-module-missing" data-module="${escapeHtml(moduleId)}" role="alert">` +
      `Unknown module: <code>${escapeHtml(moduleId)}</code></div>`
    );
  }
  return siteModule.renderHtml(moduleMarkerAttributes(marker), { site: context.site, pagePath: context.pagePath });
}

/** The marker's other `data-*` attributes, named in camel case: `data-max-width` → `maxWidth`. */
function moduleMarkerAttributes(marker: HTMLElement): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const [name, value] of Object.entries(marker.attributes)) {
    if (name === "data-module" || !name.startsWith("data-")) continue;
    attrs[name.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value;
  }
  return attrs;
}

/**
 * The element's attributes as written. `checked`, `selected` and
 * `disabled` are on only when empty, their own name or `true`, as hosted
 * LessWordPress draws them.
 */
function renderAttributes(element: HTMLElement): string {
  let html = "";
  for (const [name, value] of Object.entries(element.attributes)) {
    if (name === "checked" || name === "selected" || name === "disabled") {
      if (value === "" || value === name || value === "true") html += ` ${name}=""`;
      continue;
    }
    html += ` ${name}="${escapeHtml(value)}"`;
  }
  return html;
}

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/** Elements whose content is text as written: a script, or a stylesheet. */
const RAW_TEXT_TAGS = new Set(["script", "style"]);
