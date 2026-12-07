import newsStylesheet from "./news.css?raw";
import siteCarouselScript from "./site-carousel.js?raw";
import siteFormsScript from "./site-forms.js?raw";
import siteVideoScript from "./site-video.js?raw";
import baseStylesheet from "./styles.base.css?raw";
import tailwindBaseStylesheet from "./tailwind-base.css?raw";
import youtubeVideoAddressesScript from "./youtube-video-addresses.js?raw";

/**
 * The files every published site serves from `/shared-assets/`, the same
 * addresses hosted LessWordPress serves its shared stylesheets at:
 *
 * - `tailwind-base.css`, the base hosted pages sit on, loaded in `<head>`;
 * - `styles.base.css` and `news.css`, the shared site stylesheets the
 *   site shell links before the site's own styles;
 * - the scripts behind the carousel arrows, video popups and forms.
 */
export const TAILWIND_BASE_STYLESHEET_URL = "/shared-assets/tailwind-base.css";
export const SHARED_BASE_STYLESHEET_URL = "/shared-assets/styles.base.css";
export const SHARED_NEWS_STYLESHEET_URL = "/shared-assets/news.css";
export const SITE_SCRIPT_URLS = [
  "/shared-assets/site-carousel.js",
  "/shared-assets/site-video.js",
  "/shared-assets/site-forms.js",
];

/** Each shared file's path in a published site, and its content. */
export const SHARED_SITE_ASSET_FILES: Record<string, string> = {
  "shared-assets/tailwind-base.css": tailwindBaseStylesheet,
  "shared-assets/styles.base.css": baseStylesheet,
  "shared-assets/news.css": newsStylesheet,
  "shared-assets/site-carousel.js": siteCarouselScript,
  "shared-assets/site-video.js": siteVideoScript,
  "shared-assets/youtube-video-addresses.js": youtubeVideoAddressesScript,
  "shared-assets/site-forms.js": siteFormsScript,
};
