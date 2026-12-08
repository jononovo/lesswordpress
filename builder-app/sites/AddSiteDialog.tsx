import { parseResponse } from "hono/client";
import { builderApiClient } from "../builder-api/builder-api-client";
import { ModalDialog, ModalDialogFooter, ModalDialogHeader, useModalDialogSend } from "../builder-ui/ModalDialog";
import { NewSiteFields, useNewSiteFields } from "./NewSiteFields";

interface AddSiteDialogProps {
  onClose: () => void;
  onSiteCreated: () => Promise<void>;
}

/**
 * Hosted's "Add new site → From template" dialog. The site id is checked
 * while it's typed; `POST /api/builder/sites` makes the site from the
 * default template.
 */
export function AddSiteDialog({ onClose, onSiteCreated }: AddSiteDialogProps) {
  const newSiteFields = useNewSiteFields();
  const siteCreation = useModalDialogSend(onClose);

  async function createSite() {
    try {
      await parseResponse(builderApiClient.sites.$post({ json: newSiteFields.newSite() }));
    } catch (createError) {
      newSiteFields.showSiteIdTakenBy(createError);
      throw createError;
    }
    void onSiteCreated();
  }

  return (
    <ModalDialog
      busy={siteCreation.busy}
      onClose={onClose}
      onSubmit={(submitEvent) => siteCreation.submit(submitEvent, newSiteFields.siteIdRefused ? null : createSite)}
    >
      <ModalDialogHeader
        title="Add new site"
        description="Creates a new site by cloning the default template."
        busy={siteCreation.busy}
        onClose={onClose}
      />
      <NewSiteFields newSiteFields={newSiteFields} siteIdPlaceholder="my-new-site" displayNamePlaceholder="My New Site" />
      <ModalDialogFooter
        sendError={siteCreation.sendError}
        busy={siteCreation.busy}
        canSubmit={newSiteFields.readyToSend}
        submitLabel="Create site"
        busyLabel="Creating…"
        onCancel={onClose}
      />
    </ModalDialog>
  );
}
