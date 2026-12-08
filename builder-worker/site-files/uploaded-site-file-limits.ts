/**
 * How much a whole site sent at once may hold, as hosted LessWordPress caps
 * a site zip: 1000 files, 25 MB each, 200 MB in all. The builder app checks
 * a site zip or folder against them before uploading anything, so this file
 * stays free of zod.
 */
export const MAX_UPLOADED_SITE_FILES = 1000;
export const MAX_UPLOADED_SITE_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOADED_SITE_BYTES = 200 * 1024 * 1024;
