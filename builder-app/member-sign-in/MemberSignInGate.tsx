import { parseResponse } from "hono/client";
import type { ReactNode } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { SignedInMemberContext } from "./signed-in-member-context";
import { SignOutLink } from "./SignOutLink";

/**
 * Hosted's sign-in gate for every builder screen. Cloudflare Access has
 * signed the person in; the builder API says which member they are. When it
 * refuses them, such as someone who isn't a member, they see why and can
 * sign out.
 */
export function MemberSignInGate({ children }: { children: ReactNode }) {
  const signedInMemberData = useBuilderApiData(() => parseResponse(builderApiClient.me.$get()), "me");
  if (signedInMemberData.loadError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-sm text-neutral-600">{signedInMemberData.loadError}</p>
        <SignOutLink />
      </main>
    );
  }
  if (!signedInMemberData.data) return null;
  return (
    <SignedInMemberContext value={{ signedInMember: signedInMemberData.data, refreshSignedInMember: signedInMemberData.reload }}>
      {children}
    </SignedInMemberContext>
  );
}
