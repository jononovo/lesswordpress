/**
 * Text, or an attribute value, with the characters HTML gives a meaning to
 * written as character references, so it reads as the same text.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * A ` style="…"` attribute from CSS properties (`name:value;name:value`,
 * as hosted LessWordPress writes them), leaving out empty values; nothing
 * when every value is empty.
 */
export function inlineStyleAttribute(properties: Record<string, string>): string {
  const declarations = Object.entries(properties)
    .map(([name, value]) => [name, value.trim()])
    .filter(([, value]) => value !== "")
    .map(([name, value]) => `${name}:${value}`);
  return declarations.length > 0 ? ` style="${escapeHtml(declarations.join(";"))}"` : "";
}
