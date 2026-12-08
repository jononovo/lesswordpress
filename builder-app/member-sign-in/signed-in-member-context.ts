import { createContext, useContext } from "react";
import type { SignedInMember } from "../../builder-worker/builder-worker-context";

interface SignedInMemberSession {
  /** Who `GET /api/builder/me` says is signed in, with their role. */
  signedInMember: SignedInMember;
  /** Asks again, after a change that may be to the member themselves, such as their role. */
  refreshSignedInMember: () => Promise<void>;
}

export const SignedInMemberContext = createContext<SignedInMemberSession | null>(null);

/** The signed-in member, for any screen inside `MemberSignInGate`. */
export function useSignedInMember(): SignedInMemberSession {
  const signedInMemberSession = useContext(SignedInMemberContext);
  if (!signedInMemberSession) throw new Error("useSignedInMember is only for screens inside MemberSignInGate");
  return signedInMemberSession;
}
