import { handleFormSubmission } from "./form-submission-handler";

/**
 * The script every published site runs. Visits are served from the site's
 * files without running it; only `/api/*` requests reach it.
 */
export default {
  fetch(request, publishedSiteWorkerEnv, executionContext) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/forms/submit" && request.method === "POST") {
      return handleFormSubmission(request, publishedSiteWorkerEnv, executionContext);
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<PublishedSiteWorkerEnv>;
