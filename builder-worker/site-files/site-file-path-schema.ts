import { z } from "zod";
import { checkSiteFilePath } from "./site-file-paths";

/** A site file path in a request, checked by `checkSiteFilePath` and given without a leading slash. */
export const siteFilePathSchema = z.string().transform((inputPath, transformContext) => {
  const checkedPath = checkSiteFilePath(inputPath);
  if ("pathProblem" in checkedPath) {
    transformContext.addIssue({ code: "custom", message: checkedPath.pathProblem });
    return z.NEVER;
  }
  return checkedPath.filePath;
});
