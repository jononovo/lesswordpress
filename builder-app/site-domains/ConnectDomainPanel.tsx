import { parseResponse } from "hono/client";
import { ExternalLink } from "lucide-react";
import { useState, type FormEvent } from "react";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "../builder-ui/Button";
import { Input } from "../builder-ui/Input";
import { Notice } from "../builder-ui/Notice";

interface ConnectDomainPanelProps {
  siteId: string;
  /** The site's free workers.dev address; null while the account's workers.dev subdomain isn't known. */
  freeAddress: string | null;
  domains: string[];
  /** The member may connect and remove domains: they have `site.manage`, and the site isn't locked. */
  canManageDomains: boolean;
  onDomainsChanged: () => Promise<void>;
}

/**
 * Hosted's site addresses panel: the site's free address and its domains.
 * Connecting a domain (`POST /api/builder/sites/:id/domains`) attaches it
 * to the site's Worker on Cloudflare, or keeps it for the site's first
 * publish; removing one detaches it. Only people who may manage domains get
 * the buttons.
 */
export function ConnectDomainPanel({ siteId, freeAddress, domains, canManageDomains, onDomainsChanged }: ConnectDomainPanelProps) {
  const [hostname, setHostname] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState<string | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);

  async function changeDomains(domainChange: () => Promise<void>) {
    setBusy(true);
    setDomainError(null);
    try {
      await domainChange();
      await onDomainsChanged();
    } catch (domainChangeError) {
      setDomainError(builderApiErrorMessage(domainChangeError));
    } finally {
      setBusy(false);
    }
  }

  function connectDomain(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    void changeDomains(async () => {
      await parseResponse(builderApiClient.sites[":siteId"].domains.$post({ param: { siteId }, json: { hostname } }));
      setHostname("");
    });
  }

  const removeDomain = (domainHostname: string) =>
    changeDomains(async () => {
      await parseResponse(builderApiClient.sites[":siteId"].domains[":hostname"].$delete({ param: { siteId, hostname: domainHostname } }));
      setConfirmingRemoval(null);
    });

  return (
    <div className="space-y-4 text-sm">
      {freeAddress && (
        <div>
          <p className="text-xs text-neutral-500">Free address</p>
          <a href={freeAddress} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-neutral-900 hover:underline">
            {new URL(freeAddress).host}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {domains.length > 0 && (
        <ul className="divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {domains.map((domainHostname) => (
            <li key={domainHostname} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium text-neutral-900">{domainHostname}</span>
                {canManageDomains && (
                  <div className="ml-auto flex items-center gap-2">
                    {confirmingRemoval === domainHostname ? (
                      <>
                        <span>Remove {domainHostname}?</span>
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => void removeDomain(domainHostname)}>
                          Remove
                        </Button>
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmingRemoval(null)}>
                          Keep
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmingRemoval(domainHostname)}>
                        Remove
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManageDomains && (
        <form onSubmit={connectDomain} className="flex gap-2">
          <Input
            value={hostname}
            onChange={(changeEvent) => setHostname(changeEvent.target.value)}
            placeholder="www.example.org"
            aria-label="Domain to connect"
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
          />
          <Button type="submit" className="shrink-0" disabled={busy || hostname.trim() === ""}>
            Connect domain
          </Button>
        </form>
      )}

      {domainError && <Notice tone="error">{domainError}</Notice>}
    </div>
  );
}
