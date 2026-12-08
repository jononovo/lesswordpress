import { DetailedError, parseResponse } from "hono/client";
import { useEffect, useId, useState } from "react";
import { isValidSiteId, SITE_ID_MAX_LENGTH, SITE_ID_RULE_MESSAGE } from "../../site-publisher/published-site-worker-name";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Input } from "../builder-ui/Input";

type SiteIdStatus = { kind: "idle" } | { kind: "checking" } | { kind: "ok" } | { kind: "bad"; reason: string };

/**
 * A new site's id, display name and domains as they're typed into hosted's
 * "Add new site" dialogs, From template and Import: the id is checked
 * while it's typed, about 300 ms after typing stops.
 */
export function useNewSiteFields() {
  const [siteId, setSiteId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [domains, setDomains] = useState("");
  const [siteIdStatus, setSiteIdStatus] = useState<SiteIdStatus>({ kind: "idle" });

  useEffect(() => {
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
  }, [siteId]);

  return {
    siteId,
    setSiteId,
    displayName,
    setDisplayName,
    domains,
    setDomains,
    siteIdStatus,
    /** The id is known to be taken or invalid, so the dialog doesn't send. */
    siteIdRefused: siteIdStatus.kind === "bad",
    /** The id and the display name are filled in, and the id isn't refused or still being checked. */
    readyToSend: siteId.trim().length > 0 && displayName.trim().length > 0 && siteIdStatus.kind !== "bad" && siteIdStatus.kind !== "checking",
    /** The new site as the API takes it, the domains split at commas. */
    newSite: () => ({
      id: siteId.trim(),
      displayName: displayName.trim(),
      domains: domains
        .split(",")
        .map((domain) => domain.trim())
        .filter(Boolean),
    }),
    /** After a refused creation: when another site took the id since it was checked (409), the id's hint says so too. */
    showSiteIdTakenBy: (creationError: unknown) => {
      if (creationError instanceof DetailedError && creationError.statusCode === 409) {
        setSiteIdStatus({ kind: "bad", reason: builderApiErrorMessage(creationError) });
      }
    },
  };
}

interface NewSiteFieldsProps {
  newSiteFields: ReturnType<typeof useNewSiteFields>;
  siteIdPlaceholder: string;
  displayNamePlaceholder: string;
}

/** Hosted's Site ID (with what its check found), Display name and Domains fields. */
export function NewSiteFields({ newSiteFields, siteIdPlaceholder, displayNamePlaceholder }: NewSiteFieldsProps) {
  const siteIdInputId = useId();
  const displayNameInputId = useId();
  const domainsInputId = useId();
  const { siteId, setSiteId, displayName, setDisplayName, domains, setDomains, siteIdStatus } = newSiteFields;
  return (
    <>
      <div className="flex flex-col gap-1">
        <label htmlFor={siteIdInputId} className="text-sm font-medium text-neutral-800">
          Site ID
        </label>
        <Input
          id={siteIdInputId}
          name="slug"
          value={siteId}
          onChange={(changeEvent) => setSiteId(changeEvent.target.value.toLowerCase())}
          placeholder={siteIdPlaceholder}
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
          placeholder={displayNamePlaceholder}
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
    </>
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
