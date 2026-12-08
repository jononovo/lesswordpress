import { parseResponse } from "hono/client";
import { useState, type FormEvent } from "react";
import { hasCapability, roleLabel } from "../../builder-worker/role-permissions/role-capability-checks";
import { ROLE_PERMISSIONS } from "../../builder-worker/role-permissions/role-permissions";
import type { MemberRole } from "../../database/users-table";
import { PageNotFound } from "../app-shell/PageNotFound";
import { TopBar } from "../app-shell/TopBar";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Button } from "../builder-ui/Button";
import { Card, CardBody, CardHeader } from "../builder-ui/Card";
import { Input } from "../builder-ui/Input";
import { Notice } from "../builder-ui/Notice";
import { useSignedInMember } from "../member-sign-in/signed-in-member-context";

/** Every role, in the role table's order (admin, editor, news contributor). */
const MEMBER_ROLES_IN_ORDER = Object.keys(ROLE_PERMISSIONS) as MemberRole[];

async function loadMemberList() {
  return (await parseResponse(builderApiClient.members.$get())).items;
}

/** Hosted's Members screen, for people who may manage members (`members.manage`); anyone else finds no page here. */
export function MemberListPage() {
  const { signedInMember } = useSignedInMember();
  if (!hasCapability(signedInMember.role, "members.manage")) return <PageNotFound />;
  return (
    <>
      <TopBar title="Members" />
      <div className="flex-1 overflow-y-auto p-6">
        <MemberListEditor />
      </div>
    </>
  );
}

/**
 * Add someone by email, change a role, or remove someone, through
 * `/api/builder/members`, which keeps every rule (one member per email, at
 * least one admin) and lets the new member through Cloudflare Access.
 */
function MemberListEditor() {
  const { signedInMember, refreshSignedInMember } = useSignedInMember();
  const memberList = useBuilderApiData(loadMemberList, "member-list");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("editor");
  const [busy, setBusy] = useState(false);
  const [memberChangeError, setMemberChangeError] = useState<string | null>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState<string | null>(null);

  // After a change, the list and the signed-in member (whose own role may have changed) are loaded again, as hosted refreshes the page.
  async function changeMembers(memberChange: () => Promise<void>) {
    setBusy(true);
    setMemberChangeError(null);
    try {
      await memberChange();
      await Promise.all([memberList.reload(), refreshSignedInMember()]);
    } catch (changeFailure) {
      setMemberChangeError(builderApiErrorMessage(changeFailure));
    } finally {
      setBusy(false);
    }
  }

  function addMember(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    void changeMembers(async () => {
      await parseResponse(builderApiClient.members.$post({ json: { email, role } }));
      setEmail("");
    });
  }

  const changeMemberRole = (memberEmail: string, newRole: MemberRole) =>
    changeMembers(async () => {
      await parseResponse(builderApiClient.members[":email"].$patch({ param: { email: encodeURIComponent(memberEmail) }, json: { role: newRole } }));
    });

  const removeMember = (memberEmail: string) =>
    changeMembers(async () => {
      await parseResponse(builderApiClient.members[":email"].$delete({ param: { email: encodeURIComponent(memberEmail) } }));
      setConfirmingRemoval(null);
    });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <p className="text-sm font-semibold">Add a member</p>
        </CardHeader>
        <CardBody>
          <form onSubmit={addMember} className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs font-medium text-neutral-700">
              Email
              <Input type="email" required value={email} onChange={(changeEvent) => setEmail(changeEvent.target.value)} disabled={busy} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-neutral-700">
              Role
              <select
                value={role}
                onChange={(changeEvent) => setRole(changeEvent.target.value as MemberRole)}
                disabled={busy}
                className="h-10 rounded-md border border-neutral-300 px-2 text-sm"
              >
                {MEMBER_ROLES_IN_ORDER.map((roleOption) => (
                  <option key={roleOption} value={roleOption}>
                    {roleLabel(roleOption)}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" disabled={busy}>
              Add
            </Button>
          </form>
        </CardBody>
      </Card>

      {(memberChangeError ?? memberList.loadError) && <Notice tone="error">{memberChangeError ?? memberList.loadError}</Notice>}

      {memberList.data && (
        <Card>
          <ul className="divide-y divide-neutral-100">
            {memberList.data.map((member) => (
              <li key={member.email} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm text-neutral-900">
                    {member.email}
                    {member.email === signedInMember.email && <span className="ml-2 text-xs text-neutral-500">(you)</span>}
                  </p>
                  <p className="text-xs text-neutral-500">Joined {new Date(member.joinedAt).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Role for ${member.email}`}
                    value={member.role}
                    disabled={busy}
                    onChange={(changeEvent) => void changeMemberRole(member.email, changeEvent.target.value as MemberRole)}
                    className="h-8 rounded-md border border-neutral-300 px-2 text-sm"
                  >
                    {MEMBER_ROLES_IN_ORDER.map((roleOption) => (
                      <option key={roleOption} value={roleOption}>
                        {roleLabel(roleOption)}
                      </option>
                    ))}
                  </select>
                  {confirmingRemoval === member.email ? (
                    <>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => void removeMember(member.email)}>
                        Remove
                      </Button>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmingRemoval(null)}>
                        Keep
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmingRemoval(member.email)}>
                      Remove…
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
