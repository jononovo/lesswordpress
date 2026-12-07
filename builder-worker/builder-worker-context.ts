import type { MemberRole } from "../database/users-table";

/** The member a builder request acts for. */
export interface SignedInMember {
  email: string;
  role: MemberRole;
}

/** The builder Worker's Hono environment: its bindings, and the member sign-in sets. */
export interface BuilderWorkerContext {
  Bindings: BuilderWorkerEnv;
  Variables: { signedInMember: SignedInMember };
}
