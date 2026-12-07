import { DetailedError, parseResponse } from "hono/client";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { isValidSiteId, SITE_ID_MAX_LENGTH, SITE_ID_RULE_MESSAGE } from "../../site-publisher/published-site-worker-name";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "../builder-ui/Button";
import { Input } from "../builder-ui/Input";

interface AddSiteDialogProps {
  open: boolean;
  onClose: () => void;
  onSiteCreated: () => Promise<void>;
}

type SiteIdStatus = { kind: "idle" } | { kind: "checking" } | { kind: "ok" } | { kind: "bad"; reason: string };

/**
 * Hosted's "Add new site → From template" dialog, on the native `<dialog>`
 * (Escape, focus and the backdrop come with it). The site id is checked
 * while it's typed; `POST /api/builder/sites` makes the site from the
 * default template.
 */
export function AddSiteDialog({ open, onClose, onSiteCreated }: AddSiteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const siteIdInputId = useId();
  const displayNameInputId = useId();
  const domainsInputId = useId();

  const [siteId, setSiteId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [domains, setDomains] = useState("");
  const [siteIdStatus, setSiteIdStatus] = useState<SiteIdStatus>({ kind: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Start empty whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    setSiteId("");
    setDisplayName("");
    setDomains("");
    setSiteIdStatus({ kind: "idle" });
    setSubmitError(null);
    setSubmitting(false);
  }, [open]);

  // Ask whether the id is free about 300 ms after typing stops.
  useEffect(() => {
    if (!open) return;
    const trimmedSiteId = siteId.trim();
    if (trimmedSiteId.length === 0) {
      setSiteIdStatus({ kind: "idle" });
      return;
    }
    if (!isValidSiteId(trimmedSiteId)) {
      setSiteIdStatus({ kind: "bad", reason: SITE_ID_RULE_MESSAGE });
      return;
    }
    setSiteIdStatus({ kind: "checking" });
    const siteIdCheckAbort = new AbortController();
    const siteIdCheckTimer = window.setTimeout(async () => {
      try {
        const siteIdCheck = await parseResponse(
          builderApiClient.sites.$get({ query: { check: trimmedSiteId } }, { init: { signal: siteIdCheckAbort.signal } }),
        );
        if (!("available" in siteIdCheck)) return;
        setSiteIdStatus(siteIdCheck.available ? { kind: "ok" } : { kind: "bad", reason: siteIdCheck.reason ?? "Already in use." });
      } catch {
        if (!siteIdCheckAbort.signal.aborted) setSiteIdStatus({ kind: "idle" });
      }
    }, 300);
    return () => {
      siteIdCheckAbort.abort();
      window.clearTimeout(siteIdCheckTimer);
    };
  }, [siteId, open]);

  const handleClose = useCallback(() => {
    if (submitting) return;
    onClose();
  }, [submitting, onClose]);

  const handleBackdropClick = useCallback(
    (clickEvent: MouseEvent<HTMLDialogElement>) => {
      if (clickEvent.target === dialogRef.current) handleClose();
    },
    [handleClose],
  );

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    setSubmitError(null);
    if (siteIdStatus.kind === "bad") return;
    setSubmitting(true);
    try {
      const parsedDomains = domains
        .split(",")
        .map((domain) => domain.trim())
        .filter(Boolean);
      await parseResponse(builderApiClient.sites.$post({ json: { id: siteId.trim(), displayName: displayName.trim(), domains: parsedDomains } }));
      onClose();
      void onSiteCreated();
    } catch (createError) {
      const createErrorMessage = builderApiErrorMessage(createError);
      if (createError instanceof DetailedError && createError.statusCode === 409) setSiteIdStatus({ kind: "bad", reason: createErrorMessage });
      setSubmitError(createErrorMessage);
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit =
    !submitting &&
    siteId.trim().length > 0 &&
    displayName.trim().length > 0 &&
    siteIdStatus.kind !== "bad" &&
    siteIdStatus.kind !== "checking";

  return (
    <dialog
      ref={dialogRef}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className="m-auto w-full max-w-md rounded-lg border border-neutral-200 bg-white p-0 shadow-xl backdrop:bg-neutral-900/40"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">Add new site</h2>
            <p className="mt-1 text-sm text-neutral-500">Creates a new site by cloning the default template.</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="-mr-2 -mt-2 rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path strokeLinecap="round" d="M6 6l8 8M14 6l-8 8" />
            </svg>
          </button>
        </header>

        <div className="flex flex-col gap-1">
          <label htmlFor={siteIdInputId} className="text-sm font-medium text-neutral-800">
            Site ID
          </label>
          <Input
            id={siteIdInputId}
            name="slug"
            value={siteId}
            onChange={(changeEvent) => setSiteId(changeEvent.target.value.toLowerCase())}
            placeholder="my-new-site"
            autoComplete="off"
            autoFocus
            required
            maxLength={SITE_ID_MAX_LENGTH}
            aria-invalid={siteIdStatus.kind === "bad"}
            aria-describedby={`${siteIdInputId}-hint`}
          />
          <p id={`${siteIdInputId}-hint`} className="min-h-[1.25rem] text-xs">
            <SiteIdHint status={siteIdStatus} siteId={siteId} />
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={displayNameInputId} className="text-sm font-medium text-neutral-800">
            Display name
          </label>
          <Input
            id={displayNameInputId}
            name="displayName"
            value={displayName}
            onChange={(changeEvent) => setDisplayName(changeEvent.target.value)}
            placeholder="My New Site"
            required
            maxLength={100}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={domainsInputId} className="text-sm font-medium text-neutral-800">
            Domains <span className="font-normal text-neutral-500">(optional)</span>
          </label>
          <Input
            id={domainsInputId}
            name="domains"
            value={domains}
            onChange={(changeEvent) => setDomains(changeEvent.target.value)}
            placeholder="example.com, www.example.com"
            autoComplete="off"
          />
          <p className="text-xs text-neutral-500">Comma-separated. You can add these later from the site page.</p>
        </div>

        {submitError && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{submitError}</div>}

        <footer className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            {submitting ? "Creating…" : "Create site"}
          </Button>
        </footer>
      </form>
    </dialog>
  );
}

function SiteIdHint({ status, siteId }: { status: SiteIdStatus; siteId: string }) {
  if (siteId.trim().length === 0) {
    return <span className="text-neutral-500">Lowercase letters, numbers, and hyphens. Permanent — choose carefully.</span>;
  }
  switch (status.kind) {
    case "checking":
      return <span className="text-neutral-500">Checking availability…</span>;
    case "ok":
      return <span className="text-emerald-700">✓ Available</span>;
    case "bad":
      return <span className="text-red-700">{status.reason}</span>;
    default:
      return <span className="text-neutral-500">&nbsp;</span>;
  }
}
