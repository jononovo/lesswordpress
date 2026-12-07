const TURNSTILE_SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstileToken(input: {
  turnstileSecretKey: string;
  turnstileToken: string | undefined;
  visitorIp: string;
}): Promise<boolean> {
  if (!input.turnstileToken) return false;

  const siteverifyResponse = await fetch(TURNSTILE_SITEVERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: input.turnstileSecretKey,
      response: input.turnstileToken,
      remoteip: input.visitorIp,
    }),
  });
  if (!siteverifyResponse.ok) return false;

  const siteverifyResult: { success?: boolean } = await siteverifyResponse.json();
  return siteverifyResult.success === true;
}
