import { hasCapability } from "../../builder-worker/role-permissions/role-capability-checks";
import { Button } from "../builder-ui/Button";
import { useOpenSite } from "../open-site/open-site-context";

/**
 * Shown on every screen of a site whose live version isn't online as it
 * is: Publish, Restore or a save that went straight to it changed it, and
 * the browser hasn't put it online since, or that failed. Members whose
 * role may publish put it online here, locked site or not, as the API
 * allows; the reason a try failed stays here, so it can be tried again.
 * Others get a line in the words of hosted's draft bar.
 */
export function SiteOnlineBar() {
  const { signedInMember, putOnline } = useOpenSite();
  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="font-medium">Not online yet</p>
        <div className="ml-auto flex items-center gap-2">
          {hasCapability(signedInMember.role, "version.publish") ? (
            <Button size="sm" disabled={putOnline.running} onClick={() => void putOnline.start()}>
              {putOnline.running ? "Working…" : "Put online"}
            </Button>
          ) : (
            <p className="text-amber-800">An admin or editor puts it online.</p>
          )}
        </div>
      </div>
      {putOnline.failureMessage && <p className="mt-1 text-red-700">{putOnline.failureMessage}</p>}
    </div>
  );
}
