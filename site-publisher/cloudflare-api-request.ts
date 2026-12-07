const CLOUDFLARE_API_BASE_URL = "https://api.cloudflare.com/client/v4";

export interface CloudflareAccountCredentials {
  cloudflareApiToken: string;
  cloudflareAccountId: string;
}

interface CloudflareApiResponseEnvelope<Result> {
  success: boolean;
  result: Result;
  errors?: { code: number; message: string }[];
}

export class CloudflareApiError extends Error {
  readonly httpStatus: number;
  readonly cloudflareErrorCodes: number[];

  constructor(message: string, httpStatus: number, cloudflareErrorCodes: number[]) {
    super(message);
    this.name = "CloudflareApiError";
    this.httpStatus = httpStatus;
    this.cloudflareErrorCodes = cloudflareErrorCodes;
  }
}

/** A request body passed on as it arrived, unread, such as a form the builder app built. */
export interface RelayedRequestBody {
  body: ReadableStream | null;
  contentType: string;
}

/** Calls the Cloudflare API and unwraps its `{ success, result, errors }` envelope. */
export async function requestCloudflareApi<Result>(
  credentials: CloudflareAccountCredentials,
  apiPath: string,
  apiRequest: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    jsonBody?: unknown;
    formBody?: FormData;
    relayedBody?: RelayedRequestBody;
    extraHeaders?: Record<string, string>;
    /** Replaces the API token, e.g. with an asset upload token. */
    bearerToken?: string;
  },
): Promise<Result> {
  const requestHeaders: Record<string, string> = {
    Authorization: `Bearer ${apiRequest.bearerToken ?? credentials.cloudflareApiToken}`,
    ...apiRequest.extraHeaders,
  };
  if (apiRequest.jsonBody !== undefined) requestHeaders["Content-Type"] = "application/json";
  if (apiRequest.relayedBody) requestHeaders["Content-Type"] = apiRequest.relayedBody.contentType;

  // A streamed body needs `duplex: "half"` where fetch follows the spec (Node, for the CLI and tests); Workers ignore it.
  const apiRequestInit: RequestInit & { duplex?: "half" } = {
    method: apiRequest.method,
    headers: requestHeaders,
    body: apiRequest.jsonBody !== undefined ? JSON.stringify(apiRequest.jsonBody) : (apiRequest.formBody ?? apiRequest.relayedBody?.body),
    ...(apiRequest.relayedBody ? { duplex: "half" } : {}),
  };
  const apiResponse = await fetch(`${CLOUDFLARE_API_BASE_URL}${apiPath}`, apiRequestInit);

  let responseEnvelope: CloudflareApiResponseEnvelope<Result>;
  try {
    responseEnvelope = (await apiResponse.json()) as CloudflareApiResponseEnvelope<Result>;
  } catch {
    throw new CloudflareApiError(`Cloudflare API ${apiRequest.method} ${apiPath} answered ${apiResponse.status} without JSON`, apiResponse.status, []);
  }
  if (!apiResponse.ok || !responseEnvelope.success) {
    const apiErrors = responseEnvelope.errors ?? [];
    const errorSummary = apiErrors.map((apiError) => `${apiError.code}: ${apiError.message}`).join("; ") || "no error details";
    throw new CloudflareApiError(
      `Cloudflare API ${apiRequest.method} ${apiPath} failed (${apiResponse.status}): ${errorSummary}`,
      apiResponse.status,
      apiErrors.map((apiError) => apiError.code),
    );
  }
  return responseEnvelope.result;
}

export function cloudflareAccountApiPath(credentials: CloudflareAccountCredentials, accountApiPath: string): string {
  return `/accounts/${credentials.cloudflareAccountId}${accountApiPath}`;
}
