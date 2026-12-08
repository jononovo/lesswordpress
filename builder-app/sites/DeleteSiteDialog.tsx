import { parseResponse } from "hono/client";
import { builderApiClient } from "../builder-api/builder-api-client";
import { TypeDeleteConfirmDialog } from "../builder-ui/TypeDeleteConfirmDialog";

interface DeleteSiteDialogProps {
  siteId: string;
  displayName: string;
  onClose: () => void;
  onSiteDeleted: () => Promise<void>;
}

/**
 * Hosted's delete confirmation for a site, before `DELETE
 * /api/builder/sites/:id` runs, with the site's name and id shown so the
 * person can check which site goes.
 */
export function DeleteSiteDialog({ siteId, displayName, onClose, onSiteDeleted }: DeleteSiteDialogProps) {
  async function deleteSite() {
    await parseResponse(builderApiClient.sites[":siteId"].$delete({ param: { siteId } }));
    void onSiteDeleted();
  }

  return (
    <TypeDeleteConfirmDialog
      title="Delete site"
      description={
        <>
          This permanently removes <strong className="text-neutral-900">{displayName}</strong>{" "}
          <span className="font-mono text-xs text-neutral-500">({siteId})</span> and all of its uploaded files. This cannot be undone.
        </>
      }
      deleteLabel="Delete site"
      onDelete={deleteSite}
      onClose={onClose}
    >
      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Form submissions for this site will be kept as historical records.
      </div>
    </TypeDeleteConfirmDialog>
  );
}
