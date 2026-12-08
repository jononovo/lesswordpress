import { useState } from "react";
import { DropdownMenu, DropdownMenuItem } from "../builder-ui/DropdownMenu";
import { AddSiteDialog } from "./AddSiteDialog";
import { ImportSiteDialog } from "./ImportSiteDialog";

/** Hosted's "Add new site ▾" menu in the dashboard's top bar, with the dialogs it opens: From template and Import. */
export function AddSiteMenu({ onSiteCreated }: { onSiteCreated: () => Promise<void> }) {
  const [openDialog, setOpenDialog] = useState<"from-template" | "import" | null>(null);
  const closeDialog = () => setOpenDialog(null);
  return (
    <>
      <DropdownMenu trigger={<>Add new site</>}>
        <DropdownMenuItem onSelect={() => setOpenDialog("from-template")}>From template</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setOpenDialog("import")}>Import</DropdownMenuItem>
      </DropdownMenu>
      {openDialog === "from-template" && <AddSiteDialog onClose={closeDialog} onSiteCreated={onSiteCreated} />}
      {openDialog === "import" && <ImportSiteDialog onClose={closeDialog} onSiteImported={onSiteCreated} />}
    </>
  );
}
