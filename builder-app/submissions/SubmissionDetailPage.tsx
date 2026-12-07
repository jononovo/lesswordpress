import { parseResponse } from "hono/client";
import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { SUBMISSION_STATUSES } from "../../database/submission-statuses";
import { TopBar } from "../app-shell/TopBar";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Card, CardBody, CardHeader } from "../builder-ui/Card";
import { mergeClassNames } from "../builder-ui/class-names";
import { Notice } from "../builder-ui/Notice";

type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** Hosted's submission page: what the form sent, and where it came from, with its status to change. */
export function SubmissionDetailPage() {
  const submissionId = useParams<"submissionId">().submissionId!;
  const submissionData = useBuilderApiData(
    () => parseResponse(builderApiClient.submissions[":submissionId"].$get({ param: { submissionId } })),
    submissionId,
  );
  const [statusChanging, setStatusChanging] = useState(false);
  const [statusChangeError, setStatusChangeError] = useState<string | null>(null);

  async function changeStatus(status: SubmissionStatus) {
    setStatusChanging(true);
    setStatusChangeError(null);
    try {
      await parseResponse(builderApiClient.submissions[":submissionId"].$patch({ param: { submissionId }, json: { status } }));
      await submissionData.reload();
    } catch (changeFailure) {
      setStatusChangeError(builderApiErrorMessage(changeFailure));
    } finally {
      setStatusChanging(false);
    }
  }

  const submission = submissionData.data;
  return (
    <>
      <TopBar
        title={submission ? `Submission · ${submission.formType}` : "Submission"}
        subtitle={submission && `${submission.siteId ?? "(deleted site)"} · ${new Date(submission.createdAt).toLocaleString()}`}
        actions={
          <Link to="/submissions" className="text-sm text-neutral-600 hover:text-neutral-900">
            ← All submissions
          </Link>
        }
      />
      <div className="flex-1 overflow-y-auto p-6">
        {(statusChangeError ?? submissionData.loadError) && (
          <Notice tone="error" className="mb-4">
            {statusChangeError ?? submissionData.loadError}
          </Notice>
        )}
        {submission && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <p className="text-sm font-semibold">Payload</p>
              </CardHeader>
              <CardBody>
                <dl className="space-y-3 text-sm">
                  {Object.entries(submission.payload).map(([fieldName, fieldValue]) => (
                    <div key={fieldName} className="grid grid-cols-3 gap-3">
                      <dt className="font-medium text-neutral-600">{fieldName}</dt>
                      <dd className="col-span-2 whitespace-pre-wrap break-words text-neutral-900">
                        {typeof fieldValue === "string" ? fieldValue : JSON.stringify(fieldValue, null, 2)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader>
                <p className="text-sm font-semibold">Metadata</p>
              </CardHeader>
              <CardBody className="space-y-2 text-xs text-neutral-700">
                <SubmissionMetadataRow label="Site">{submission.siteId ?? "(deleted site)"}</SubmissionMetadataRow>
                <SubmissionMetadataRow label="Page">{submission.pagePath ?? "—"}</SubmissionMetadataRow>
                <SubmissionMetadataRow label="Status">
                  <select
                    aria-label="Status"
                    value={submission.status}
                    disabled={statusChanging}
                    onChange={(changeEvent) => void changeStatus(changeEvent.target.value as SubmissionStatus)}
                    className="h-7 rounded-md border border-neutral-300 px-1.5 text-xs"
                  >
                    {SUBMISSION_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </SubmissionMetadataRow>
                <SubmissionMetadataRow label="Email">{submission.contactEmail ?? "—"}</SubmissionMetadataRow>
                <SubmissionMetadataRow label="IP hash" mono>
                  {submission.ipHash ?? "—"}
                </SubmissionMetadataRow>
                <SubmissionMetadataRow label="Referer" mono>
                  {submission.referer ?? "—"}
                </SubmissionMetadataRow>
                <SubmissionMetadataRow label="UA" mono>
                  {submission.userAgent ?? "—"}
                </SubmissionMetadataRow>
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

function SubmissionMetadataRow({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <span className="text-neutral-500">{label}</span>
      <span className={mergeClassNames(mono && "font-mono", "col-span-2 break-words text-neutral-900")}>{children}</span>
    </div>
  );
}
