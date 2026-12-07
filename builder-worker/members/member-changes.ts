import { eq } from "drizzle-orm";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { usersTable, type MemberRole } from "../../database/users-table";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { findMembersAccessPolicy, setAccessPolicyMemberEmails } from "./access-policy-member-emails";
import { countOtherAdmins, findMemberRole, listMembers, type Member } from "./member-records";

/**
 * Adds a member. The Access policy lets their email in first; if Cloudflare
 * refuses, nothing is saved. They sign in with a code Access emails them.
 */
export async function addMember(builderWorkerEnv: BuilderWorkerEnv, newMember: { email: string; role: MemberRole }, addedBy: string): Promise<Member> {
  const database = drizzle(builderWorkerEnv.DB);
  if (await findMemberRole(database, newMember.email)) refuseBuilderRequest(400, { error: `${newMember.email} is already a member.` });
  const membersAccessPolicy = findMembersAccessPolicy(builderWorkerEnv);
  if (membersAccessPolicy) {
    const memberEmails = (await listMembers(database)).map((member) => member.email);
    await setAccessPolicyMemberEmails(membersAccessPolicy, [...memberEmails, newMember.email]);
  }
  const joinedAt = new Date();
  await database.batch([
    database.insert(usersTable).values({ email: newMember.email, role: newMember.role, createdAt: joinedAt, updatedAt: joinedAt }),
    auditLogEntryStatement(database, {
      actorEmail: addedBy,
      action: "member.add",
      siteId: null,
      target: newMember.email,
      metadata: { role: newMember.role },
    }),
  ]);
  return { email: newMember.email, role: newMember.role, joinedAt };
}

/** Changes a member's role. The last admin can't stop being one. */
export async function changeMemberRole(database: DrizzleD1Database, memberEmail: string, role: MemberRole, changedBy: string): Promise<void> {
  const currentRole = await requireMemberRole(database, memberEmail);
  if (currentRole === "admin" && role !== "admin") await requireAnotherAdmin(database, memberEmail);
  await database.batch([
    database.update(usersTable).set({ role, updatedAt: new Date() }).where(eq(usersTable.email, memberEmail)),
    auditLogEntryStatement(database, {
      actorEmail: changedBy,
      action: "member.update",
      siteId: null,
      target: memberEmail,
      metadata: { role: { from: currentRole, to: role } },
    }),
  ]);
}

/** Removes a member, from the Access policy first. The last admin can't be removed. */
export async function removeMember(builderWorkerEnv: BuilderWorkerEnv, memberEmail: string, removedBy: string): Promise<void> {
  const database = drizzle(builderWorkerEnv.DB);
  const currentRole = await requireMemberRole(database, memberEmail);
  if (currentRole === "admin") await requireAnotherAdmin(database, memberEmail);
  const membersAccessPolicy = findMembersAccessPolicy(builderWorkerEnv);
  if (membersAccessPolicy) {
    const memberEmails = (await listMembers(database)).map((member) => member.email);
    await setAccessPolicyMemberEmails(
      membersAccessPolicy,
      memberEmails.filter((remainingEmail) => remainingEmail !== memberEmail),
    );
  }
  await database.batch([
    database.delete(usersTable).where(eq(usersTable.email, memberEmail)),
    auditLogEntryStatement(database, {
      actorEmail: removedBy,
      action: "member.remove",
      siteId: null,
      target: memberEmail,
      metadata: { role: currentRole },
    }),
  ]);
}

async function requireMemberRole(database: DrizzleD1Database, memberEmail: string): Promise<MemberRole> {
  const memberRole = await findMemberRole(database, memberEmail);
  if (!memberRole) refuseBuilderRequest(404, { error: "That person is not a member of this organization." });
  return memberRole;
}

async function requireAnotherAdmin(database: DrizzleD1Database, memberEmail: string): Promise<void> {
  if ((await countOtherAdmins(database, memberEmail)) === 0) {
    refuseBuilderRequest(400, { error: "An organization needs at least one admin." });
  }
}
