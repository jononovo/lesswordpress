import { useState } from "react";
import { DropdownMenu, DropdownMenuItem } from "../builder-ui/DropdownMenu";
import { AddSiteDialog } from "./AddSiteDialog";

/** Hosted's "Add new site ▾" menu in the dashboard's top bar, with the dialog it opens. */
export function AddSiteMenu({ onSiteCreated }: { onSiteCreated: () => Promise<void> }) {
  const [addSiteDialogOpen, setAddSiteDialogOpen] = useState(false);
  return (
    <>
      <DropdownMenu trigger={<>Add new site</>}>
        <DropdownMenuItem onSelect={() => setAddSiteDialogOpen(true)}>From template</DropdownMenuItem>
      </DropdownMenu>
      <AddSiteDialog open={addSiteDialogOpen} onClose={() => setAddSiteDialogOpen(false)} onSiteCreated={onSiteCreated} />
    </>
  );
}
