import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/** What a refused builder request answers, as in hosted LessWordPress: `{ error }`, with a `message` for people when there is one. */
export interface BuilderRequestRefusal {
  error: string;
  message?: string;
}

/** Ends the request with a JSON refusal; the builder Worker's error handler sends it. */
export function refuseBuilderRequest(httpStatus: ContentfulStatusCode, refusal: BuilderRequestRefusal): never {
  throw new HTTPException(httpStatus, { res: Response.json(refusal, { status: httpStatus }) });
}
