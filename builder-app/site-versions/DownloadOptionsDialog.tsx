import { Download, Info } from "lucide-react";
import { useId, useState } from "react";
import type { SiteDownloadChoices } from "../../site-zips/site-download-zip";
import { ModalDialog, ModalDialogFooter, ModalDialogHeader, useModalDialogSend } from "../builder-ui/ModalDialog";

interface DownloadOptionsDialogProps {
  onClose: () => void;
  /** Builds the zip and saves it; the dialog closes once it resolves, or shows why it failed. */
  onDownload: (siteDownloadChoices: SiteDownloadChoices) => Promise<void>;
}

/** What each choice holds, as hosted's tooltips say it; the general folder's contents are this edition's. */
const SITE_DOWNLOAD_CHOICE_TOOLTIPS: Record<keyof SiteDownloadChoices, string> = {
  files:
    "HTML pages, stylesheets, header/footer fragments, and config.json — the editable source files of your site. Smallest download. This is what gets re-imported if you upload the zip back.",
  images:
    "All images currently used by your site (logos, photos, icons), preserving their folder structure under `images/`. Significantly increases download size depending on your media library.",
  general:
    "A wrapper folder (`_general/`) containing the shared stylesheets every site uses, a tiny browser viewer with your site's pages (index.html + viewer.js), a README and the site skill for AI agents. Double-click `_general/index.html` to preview your site locally — no install, no server. The download is wrapped in a master folder so the general folder sits alongside your site folder. The general folder is ignored on re-upload.",
};

/** The download button's label for the choices, as hosted words it. */
function downloadButtonLabel({ files, images, general }: SiteDownloadChoices): string {
  if (files && images && general) return "Download full bundle";
  if (files && images && !general) return "Download files + images";
  if (files && !images && general) return "Download files + general folder";
  if (files && !images && !general) return "Download files only";
  if (!files && images && general) return "Download images + general folder";
  if (!files && images && !general) return "Download images only";
  if (!files && !images && general) return "Download general folder";
  return "Choose at least one";
}

/**
 * Hosted's Download options: which parts of the site go in the zip, Files
 * only at first, the lightest and most common backup. Each choice has
 * hosted's tooltip on what it holds.
 */
export function DownloadOptionsDialog({ onClose, onDownload }: DownloadOptionsDialogProps) {
  const [siteDownloadChoices, setSiteDownloadChoices] = useState<SiteDownloadChoices>({ files: true, images: false, general: false });
  const siteDownload = useModalDialogSend(onClose);
  const anyChosen = siteDownloadChoices.files || siteDownloadChoices.images || siteDownloadChoices.general;
  const choose = (choice: keyof SiteDownloadChoices) => (chosen: boolean) => setSiteDownloadChoices((choices) => ({ ...choices, [choice]: chosen }));

  return (
    <ModalDialog
      busy={siteDownload.busy}
      onClose={onClose}
      onSubmit={(submitEvent) => siteDownload.submit(submitEvent, anyChosen ? () => onDownload(siteDownloadChoices) : null)}
    >
      <ModalDialogHeader
        title="Download options"
        description="Choose what to include in the zip. Files only is recommended for backups."
        busy={siteDownload.busy}
        onClose={onClose}
      />
      <div className="flex flex-col gap-3">
        <DownloadChoiceRow label="Files" tooltip={SITE_DOWNLOAD_CHOICE_TOOLTIPS.files} checked={siteDownloadChoices.files} onChange={choose("files")} />
        <DownloadChoiceRow label="Images" tooltip={SITE_DOWNLOAD_CHOICE_TOOLTIPS.images} checked={siteDownloadChoices.images} onChange={choose("images")} />
        <DownloadChoiceRow
          label="General folder"
          tooltip={SITE_DOWNLOAD_CHOICE_TOOLTIPS.general}
          checked={siteDownloadChoices.general}
          onChange={choose("general")}
        />
      </div>
      <ModalDialogFooter
        sendError={siteDownload.sendError}
        busy={siteDownload.busy}
        canSubmit={anyChosen}
        submitLabel={
          <>
            <Download className="h-4 w-4" />
            {downloadButtonLabel(siteDownloadChoices)}
          </>
        }
        busyLabel="Downloading…"
        onCancel={onClose}
      />
    </ModalDialog>
  );
}

interface DownloadChoiceRowProps {
  label: string;
  tooltip: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A choice's checkbox, and its tooltip, which hovering or focusing the info button shows. */
function DownloadChoiceRow({ label, tooltip, checked, onChange }: DownloadChoiceRowProps) {
  const checkboxId = useId();
  const tooltipId = `${checkboxId}-tip`;
  return (
    <div className="flex items-start gap-3">
      <input
        id={checkboxId}
        type="checkbox"
        checked={checked}
        onChange={(changeEvent) => onChange(changeEvent.target.checked)}
        className="mt-1 h-4 w-4 cursor-pointer rounded border-neutral-300 accent-neutral-900"
      />
      <div className="flex-1">
        <div className="group relative inline-flex items-center gap-1">
          <label htmlFor={checkboxId} className="cursor-pointer text-sm font-medium text-neutral-900">
            {label}
          </label>
          <button
            type="button"
            aria-describedby={tooltipId}
            title={tooltip}
            className="rounded text-neutral-400 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
          >
            <Info className="h-3.5 w-3.5" />
            <span className="sr-only">What does {label} include?</span>
          </button>
          <div
            role="tooltip"
            id={tooltipId}
            className="pointer-events-none absolute left-0 top-full z-10 mt-1 hidden w-72 rounded-md border border-neutral-200 bg-white p-3 text-xs leading-relaxed text-neutral-700 shadow-lg group-focus-within:block group-hover:block"
          >
            {tooltip}
          </div>
        </div>
      </div>
    </div>
  );
}
