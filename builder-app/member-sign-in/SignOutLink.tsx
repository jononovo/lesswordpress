/**
 * Signs the member out of Cloudflare Access, which signs them in to the
 * builder; their next visit asks for a new emailed code. Styled as hosted's
 * sign-out button.
 */
export function SignOutLink() {
  return (
    <a
      href="/cdn-cgi/access/logout"
      className="inline-flex h-8 items-center rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100"
    >
      Sign out
    </a>
  );
}
