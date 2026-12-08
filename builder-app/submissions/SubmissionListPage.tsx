import { parseResponse } from "hono/client";
import type { FormEvent, ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { SUBMISSION_STATUSES } from "../../database/submission-statuses";
import { FORM_TYPES } from "../../published-site-worker/form-types";
import { TopBar } from "../app-shell/TopBar";
import { builderApiClient } from "../builder-api/builder-api-client";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Card } from "../builder-ui/Card";
import { Notice } from "../builder-ui/Notice";
import { requestSiteList } from "../sites/site-list-request";

const SUBMISSIONS_PER_PAGE = 50;

/** The inbox's filters and page, from the address (`?site=&formType=&status=&offset=`) as hosted reads them. */
function readSubmissionFilter(searchParams: URLSearchParams) {
  const formType = searchParams.get("formType");
  const status = searchParams.get("status");
  return {
    siteId: searchParams.get("site") || undefined,
    formType: FORM_TYPES.find((knownFormType) => knownFormType === formType),
    status: SUBMISSION_STATUSES.find((knownStatus) => knownStatus === status),
    offset: Math.max(0, Number(searchParams.get("offset") ?? "0") || 0),
  };
}

type SubmissionFilter = ReturnType<typeof readSubmissionFilter>;

/** One page of submissions for the filters. */
function requestSubmissionPage({ siteId, formType, status, offset }: SubmissionFilter) {
  return parseResponse(builderApiClient.submissions.$get({ query: { siteId, formType, status, offset: String(offset), limit: String(SUBMISSIONS_PER_PAGE) } }));
}

/** Hosted's form inbox: every site's submissions, newest first, filtered and a page at a time. */
export function SubmissionListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const submissionFilter = readSubmissionFilter(searchParams);
  const submissionPage = useBuilderApiData(() => requestSubmissionPage(submissionFilter), JSON.stringify(submissionFilter));
  // The sites the Site filter offers. They don't change with the filters, so they load once.
  const siteList = useBuilderApiData(requestSiteList, "site-list");

  function applyFilters(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    const chosenFilters = new FormData(submitEvent.currentTarget);
    setSearchParams([...chosenFilters].filter((chosenFilter): chosenFilter is [string, string] => chosenFilter[1] !== ""));
  }

  function submissionPageHref(offset: number): string {
    const pageSearchParams = new URLSearchParams(searchParams);
    pageSearchParams.set("offset", String(offset));
    return `?${pageSearchParams}`;
  }

  const inbox = submissionPage.data;
  const sites = siteList.data;
  const loadError = submissionPage.loadError ?? siteList.loadError;
  return (
    <>
      <TopBar title="Submissions" subtitle={inbox && `${inbox.total} total`} />
      <div className="flex-1 overflow-y-auto p-6">
        {loadError && (
          <Notice tone="error" className="mb-4">
            {loadError}
          </Notice>
        )}
        {inbox && sites && (
          <>
            <Card className="mb-4 p-4">
              <form key={searchParams.toString()} className="flex flex-wrap items-end gap-3" onSubmit={applyFilters}>
                <SubmissionFilterField label="Site">
                  <select name="site" defaultValue={submissionFilter.siteId ?? ""} className="h-9 rounded-md border border-neutral-300 px-2 text-sm">
                    <option value="">All</option>
                    {sites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.displayName}
                      </option>
                    ))}
                  </select>
                </SubmissionFilterField>
                <SubmissionFilterField label="Form type">
                  <select name="formType" defaultValue={submissionFilter.formType ?? ""} className="h-9 rounded-md border border-neutral-300 px-2 text-sm">
                    <option value="">All</option>
                    {FORM_TYPES.map((formType) => (
                      <option key={formType} value={formType}>
                        {formType}
                      </option>
                    ))}
                  </select>
                </SubmissionFilterField>
                <SubmissionFilterField label="Status">
                  <select name="status" defaultValue={submissionFilter.status ?? ""} className="h-9 rounded-md border border-neutral-300 px-2 text-sm">
                    <option value="">All</option>
                    {SUBMISSION_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </SubmissionFilterField>
                <button type="submit" className="h-9 rounded-md bg-neutral-900 px-3 text-sm font-medium text-white">
                  Apply
                </button>
                <Link to="/submissions" className="h-9 rounded-md border border-neutral-300 px-3 text-sm leading-9">
                  Reset
                </Link>
              </form>
            </Card>
            {inbox.items.length === 0 ? (
              <Notice tone="info">No submissions match the filters.</Notice>
            ) : (
              <Card>
                <table className="w-full text-sm">
                  <thead className="border-b border-neutral-200 bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                    <tr>
                      <th className="px-4 py-2">Received</th>
                      <th className="px-4 py-2">Site</th>
                      <th className="px-4 py-2">Form</th>
                      <th className="px-4 py-2">Contact</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {inbox.items.map((submission) => (
                      <tr key={submission.id} className="border-b border-neutral-100">
                        <td className="px-4 py-2 text-neutral-700">{new Date(submission.createdAt).toLocaleString()}</td>
                        <td className="px-4 py-2 font-mono text-xs">{submission.siteId ?? "(deleted site)"}</td>
                        <td className="px-4 py-2">{submission.formType}</td>
                        <td className="truncate px-4 py-2">{submission.contactEmail ?? "—"}</td>
                        <td className="px-4 py-2">
                          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs">{submission.status}</span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <Link to={`/submissions/${submission.id}`} className="text-xs font-medium text-neutral-900 hover:underline">
                            Open →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-500">
              <span>
                Showing {inbox.items.length} of {inbox.total}
              </span>
              <div className="flex items-center gap-2">
                {submissionFilter.offset > 0 && (
                  <Link
                    className="rounded border border-neutral-300 px-2 py-1"
                    to={submissionPageHref(Math.max(0, submissionFilter.offset - SUBMISSIONS_PER_PAGE))}
                  >
                    ← Prev
                  </Link>
                )}
                {submissionFilter.offset + SUBMISSIONS_PER_PAGE < inbox.total && (
                  <Link className="rounded border border-neutral-300 px-2 py-1" to={submissionPageHref(submissionFilter.offset + SUBMISSIONS_PER_PAGE)}>
                    Next →
                  </Link>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function SubmissionFilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col text-xs font-medium text-neutral-600">
      {label}
      {children}
    </label>
  );
}
