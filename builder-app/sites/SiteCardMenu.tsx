import { parseResponse } from "hono/client";
import { MoreVertical } from "lucide-react";
import { useState } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { DropdownMenu, DropdownMenuItem } from "../builder-ui/DropdownMenu";
import { DeleteSiteDialog } from "./DeleteSiteDialog";

interface SiteCardMenuProps {
  siteId: string;
  displayName: string;
  locked: boolean;
  /** Reloads the dashboard after a lock, an unlock or a delete. */
  onSiteChanged: () => Promise<void>;
}

/**
 * Hosted's three-dots menu on a dashboard site card: Lock or Unlock (`POST`
 * or `DELETE /api/builder/sites/:id/lock`), and Delete, which a locked site
 * refuses until it's unlocked. A failed lock change shows under the menu.
 */
export function SiteCardMenu({ siteId, displayName, locked, onSiteChanged }: SiteCardMenuProps) {
  const [deleteSiteDialogOpen, setDeleteSiteDialogOpen] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockChanging, setLockChanging] = useState(false);

  async function toggleLock() {
    setLockError(null);
    setLockChanging(true);
    try {
      const siteLock = builderApiClient.sites[":siteId"].lock;
      if (locked) await parseResponse(siteLock.$delete({ param: { siteId } }));
      else await parseResponse(siteLock.$post({ param: { siteId } }));
      await onSiteChanged();
    } catch (lockChangeError) {
      setLockError(builderApiErrorMessage(lockChangeError));
    } finally {
      setLockChanging(false);
    }
  }

  return (
    <div className="relative">
      <DropdownMenu variant="icon" ariaLabel={`Actions for ${displayName}`} trigger={<MoreVertical className="h-4 w-4" aria-hidden="true" />}>
        <DropdownMenuItem onSelect={() => void toggleLock()} disabled={lockChanging}>
          {locked ? "Unlock" : "Lock"}
        </DropdownMenuItem>
        <DropdownMenuItem danger disabled={locked} hint={locked ? "Unlock first" : undefined} onSelect={() => setDeleteSiteDialogOpen(true)}>
          Delete
        </DropdownMenuItem>
      </DropdownMenu>
      {lockError && (
        <p className="absolute right-0 top-9 z-30 whitespace-nowrap rounded border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800 shadow">{lockError}</p>
      )}
      <DeleteSiteDialog
        open={deleteSiteDialogOpen}
        siteId={siteId}
        displayName={displayName}
        onClose={() => setDeleteSiteDialogOpen(false)}
        onSiteDeleted={onSiteChanged}
      />
    </div>
  );
}
