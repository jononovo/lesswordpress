import { Outlet } from "react-router";
import { hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import { useSignedInMember } from "../member-sign-in/signed-in-member-context";
import { Sidebar } from "./Sidebar";

/**
 * Hosted's chrome for the top-level screens (sites, submissions, members):
 * the sidebar in root mode beside the screen, with Members for people who
 * may manage them. A site's screens have their own, in `OpenSiteLayout`.
 */
export function RootShellLayout() {
  const { signedInMember } = useSignedInMember();
  return (
    <div className="flex h-screen w-screen bg-neutral-50">
      <Sidebar mode={{ kind: "root", showMembers: hasCapability(signedInMember.role, "members.manage") }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </div>
    </div>
  );
}
