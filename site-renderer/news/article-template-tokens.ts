import { escapeHtml } from "../html-writing";

/**
 * `{{token}}` substitution for the article template
 * (`pages/news_article_template.html`). Deliberately not a templating
 * engine: `{{name}}` becomes the value of `name` in `tokens`, HTML-escaped,
 * and an unknown or empty token becomes nothing. The article body is not a
 * token: it fills `<div data-slot="news-body">` through the renderer's slot
 * markers, so the rendered markdown never passes through the escaping.
 */
export function substituteArticleTemplateTokens(html: string, tokens: Record<string, string>): string {
  return html.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (_, name: string) => {
    const value = Object.hasOwn(tokens, name) ? tokens[name] : undefined;
    return value ? escapeHtml(value) : "";
  });
}
