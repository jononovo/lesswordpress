import { and, asc, count, eq, ne } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { usersTable, type MemberRole } from "../../database/users-table";

export interface Member {
  email: string;
  role: MemberRole;
  joinedAt: Date;
}

/** Emails are kept trimmed and lower-cased, so one person is one member however they type it. */
export function normalizeMemberEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function findMemberRole(database: DrizzleD1Database, memberEmail: string): Promise<MemberRole | undefined> {
  const [member] = await database
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.email, normalizeMemberEmail(memberEmail)))
    .limit(1);
  return member?.role;
}

/** Every member, by email. */
export function listMembers(database: DrizzleD1Database): Promise<Member[]> {
  return database
    .select({ email: usersTable.email, role: usersTable.role, joinedAt: usersTable.createdAt })
    .from(usersTable)
    .orderBy(asc(usersTable.email));
}

/** How many admins there are besides this member. */
export async function countOtherAdmins(database: DrizzleD1Database, memberEmail: string): Promise<number> {
  const [adminCount] = await database
    .select({ admins: count() })
    .from(usersTable)
    .where(and(eq(usersTable.role, "admin"), ne(usersTable.email, memberEmail)));
  return adminCount?.admins ?? 0;
}
