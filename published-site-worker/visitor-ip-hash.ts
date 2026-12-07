/** SHA-256 of `<salt>:<ip>`, first 32 hex characters, as hosted LessWordPress stores it. */
export async function hashVisitorIp(visitorIp: string, ipHashSalt: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${ipHashSalt}:${visitorIp}`),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}
