import { vi } from "vitest";
import type { CloudflareAccountCredentials } from "./cloudflare-api-request";

export const testCredentials: CloudflareAccountCredentials = {
  cloudflareApiToken: "test-api-token",
  cloudflareAccountId: "test-account",
};

export interface RecordedCloudflareApiCall {
  method: string;
  url: URL;
  authorization: string | null;
  jsonBody?: any;
  formBody?: FormData;
}

interface FakeCloudflareApiAnswer {
  httpStatus?: number;
  result?: unknown;
  errors?: { code: number; message: string }[];
}

/** Answers every Cloudflare API call the code under test makes, and records them. */
export function fakeCloudflareApi(answerCall: (apiCall: RecordedCloudflareApiCall) => FakeCloudflareApiAnswer) {
  const recordedCalls: RecordedCloudflareApiCall[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const apiRequest = new Request(input, init);
    const contentType = apiRequest.headers.get("content-type") ?? "";
    const apiCall: RecordedCloudflareApiCall = {
      method: apiRequest.method,
      url: new URL(apiRequest.url),
      authorization: apiRequest.headers.get("authorization"),
    };
    if (contentType.includes("application/json")) apiCall.jsonBody = await apiRequest.json();
    if (contentType.includes("multipart/form-data")) apiCall.formBody = await apiRequest.formData();
    recordedCalls.push(apiCall);
    const answer = answerCall(apiCall);
    const httpStatus = answer.httpStatus ?? 200;
    return Response.json(
      { success: httpStatus < 400, result: answer.result ?? null, errors: answer.errors ?? [] },
      { status: httpStatus },
    );
  });
  return recordedCalls;
}
