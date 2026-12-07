/**
 * The page path an address names, as pages are looked up: `/about` →
 * `about` (`pages/about.html`), `/` → `index`. Null for an address no page
 * can have: one that leaves the site folder, or holds anything but
 * letters, digits, `-`, `_` and `/`.
 */
export function resolvePagePath(address: string): string | null {
  let path = address.trim();
  if (!path || path === "/") return "index";
  if (path.startsWith("/")) path = path.slice(1);
  if (path.endsWith("/")) path = path.slice(0, -1);
  if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  if (path.includes("..") || path.includes("\\") || path.startsWith("/")) return null;
  if (!/^[a-zA-Z0-9_\-/]+$/.test(path)) return null;
  return path;
}
