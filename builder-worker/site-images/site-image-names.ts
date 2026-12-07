import { z } from "zod";
import { checkSiteFilePath } from "../site-files/site-file-paths";

/** A site's images live in its `images/` folder, so backups and restores carry them with the pages. */
export const SITE_IMAGES_FOLDER = "images";

/**
 * The name of an uploaded image, as hosted LessWordPress allows it: a flat
 * file name of letters, digits, `.`, `_` and `-`, at most 200 characters,
 * optionally under `news/` for article images. Its extension must be one a
 * site file may have.
 */
export const uploadedSiteImageNameSchema = z
  .string()
  .trim()
  .min(1, "Filename required")
  .max(200, "Image filename too long")
  .refine((imageName) => !imageName.startsWith(".") && !imageName.includes(".."), "Invalid image filename")
  .refine(
    (imageName) => /^[A-Za-z0-9._-]+$/.test(imageName.startsWith("news/") ? imageName.slice("news/".length) : imageName),
    "Image upload takes a flat filename of letters, digits, dot, dash or underscore, or one under news/",
  )
  .refine((imageName) => "filePath" in checkSiteFilePath(`${SITE_IMAGES_FOLDER}/${imageName}`), "That kind of file isn't an image a site can hold");

/** The path of an image to delete, under the `images/` folder, at any depth. */
export const siteImagePathSchema = z
  .string()
  .refine((imagePath) => "filePath" in checkSiteFilePath(`${SITE_IMAGES_FOLDER}/${imagePath}`), "Invalid image path");

/** The image types an upload may say it is, as hosted LessWordPress allows. */
export const UPLOADED_SITE_IMAGE_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml", "image/x-icon"]);

/** At most 8 MB an image, as in hosted LessWordPress. */
export const MAX_UPLOADED_SITE_IMAGE_BYTES = 8 * 1024 * 1024;
