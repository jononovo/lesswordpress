import type { HTMLElement, Node } from "node-html-parser";

/**
 * Page templates. A page names one in its `<head>`:
 *
 *   <meta name="page-template" content="standard">
 *
 * and is then drawn inside the site's `page-templates/standard.html`. The
 * template marks its places with the slot marker `<div data-slot="<place>">`,
 * which may hold default content. Each of the page's top-level elements
 * with `slot="<place>"` goes into that place; the rest of the page goes
 * into `<div data-slot="page-body">`, which every page template must have.
 *
 * A page that names no template is drawn as written: the blank page.
 */

/** The place in a page template that receives the rest of the page. */
export const PAGE_BODY_SLOT = "page-body";

/** The template a page names, or null for a page drawn as written. */
export function pageTemplateName(page: HTMLElement): string | null {
  const name = page.querySelector('meta[name="page-template"]')?.getAttribute("content")?.trim();
  return name || null;
}

/**
 * The page's top-level nodes, grouped by the template place they go into.
 * An element whose `slot` names one of `templateSlots` goes there, without
 * the attribute. Everything else stays in the page body, including an
 * element whose `slot` the template doesn't have, so no content is lost.
 */
export function groupPageNodesBySlot(nodes: Node[], templateSlots: Set<string>): Map<string, Node[]> {
  const groups = new Map<string, Node[]>([[PAGE_BODY_SLOT, []]]);
  for (const node of nodes) {
    const element = node as HTMLElement;
    const slot = element.tagName ? element.getAttribute("slot") : undefined;
    if (!slot || slot === PAGE_BODY_SLOT || !templateSlots.has(slot)) {
      groups.get(PAGE_BODY_SLOT)!.push(node);
      continue;
    }
    element.removeAttribute("slot");
    groups.set(slot, [...(groups.get(slot) ?? []), node]);
  }
  return groups;
}

/**
 * The names of the slot markers (`<div data-slot="<name>">`) in a
 * template's HTML, so a caller can check a template has a place before
 * using it.
 */
export function slotNamesIn(html: string): Set<string> {
  const names = new Set<string>();
  for (const match of html.matchAll(/<div\b[^>]*\bdata-slot\s*=\s*["']([^"']+)["']/gi)) {
    names.add(match[1]!);
  }
  return names;
}
