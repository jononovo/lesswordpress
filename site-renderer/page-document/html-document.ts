import { TAILWIND_BASE_STYLESHEET_URL } from "../site-assets/shared-site-assets";

/**
 * A whole HTML document, built like hosted LessWordPress builds its pages:
 * the charset, the viewport and the base stylesheet every hosted page
 * loads, then the head tags it is given, and the body class hosted pages
 * have.
 */
export function htmlDocument(headTagsHtml: string, bodyHtml: string): string {
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<link rel="stylesheet" href="${TAILWIND_BASE_STYLESHEET_URL}">`,
    headTagsHtml,
    "</head>",
    `<body class="min-h-screen bg-neutral-50 text-neutral-900 antialiased">${bodyHtml}</body></html>`,
  ].join("\n");
}
