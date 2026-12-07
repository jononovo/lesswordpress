import { Outlet } from "react-router";
import { Sidebar } from "./Sidebar";

/**
 * Hosted's chrome for the top-level screens (sites, submissions, members):
 * the sidebar in root mode beside the screen. A site's screens have their
 * own, in `OpenSiteLayout`.
 */
export function RootShellLayout() {
  return (
    <div className="flex h-screen w-screen bg-neutral-50">
      <Sidebar mode={{ kind: "root" }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </div>
    </div>
  );
}
