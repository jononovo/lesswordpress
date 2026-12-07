import { escapeHtml, inlineStyleAttribute } from "../html-writing";
import { youtubeThumbnailUrl } from "../site-assets/youtube-video-addresses.js";
import { VIDEO_POPUP_DIALOG_HTML } from "../video/video-popup-dialog";
import type { SiteModule } from "./site-module";

/**
 * A video tile: a muted looping preview, or a still, with a play button that
 * opens the YouTube video in a popup (`site-assets/site-video.js`).
 *
 *   <div data-module="explainer-video"
 *        data-youtube-id="4G5HFEMRm1k"
 *        data-poster="/images/poster.jpg"   optional; YouTube's own still by default
 *        data-mp4="/images/loop.mp4"        optional looping preview
 *        data-webm="/images/loop.webm"      optional looping preview
 *        data-aspect="16/9"
 *        data-max-width="1000px">
 *   </div>
 *
 * Without `data-youtube-id` the tile is a decorative autoplay loop. The look
 * comes from the `.site-video*` rules in the shared `styles.base.css`; size
 * and shape come from the attributes. The play button carries the video's
 * id for the script.
 */
export const explainerVideo: SiteModule = {
  id: "explainer-video",
  renderHtml(attrs) {
    const youtubeId = attrs.youtubeId ?? "";
    const poster = attrs.poster || (youtubeId ? youtubeThumbnailUrl(youtubeId) : "");
    const mp4 = attrs.mp4 ?? "";
    const webm = attrs.webm ?? "";
    const style = inlineStyleAttribute({ "aspect-ratio": attrs.aspect ?? "16/9", "max-width": attrs.maxWidth ?? "1000px" });

    const preview =
      `<video class="site-video-media" autoplay loop muted playsinline${poster ? ` poster="${escapeHtml(poster)}"` : ""}>` +
      (webm ? `<source src="${escapeHtml(webm)}" type="video/webm">` : "") +
      (mp4 ? `<source src="${escapeHtml(mp4)}" type="video/mp4">` : "") +
      `</video>`;

    if (!youtubeId) return `<div class="site-video"${style}>${preview}</div>`;
    return (
      `<button type="button" class="site-video site-video-button"${style} aria-label="Play video" data-youtube-id="${escapeHtml(youtubeId)}">` +
      preview +
      `<span class="site-video-play" aria-hidden="true"><svg viewBox="0 0 28 32" aria-hidden="true"><path d="M2 2 L26 16 L2 30 Z"></path></svg></span>` +
      `</button>` +
      VIDEO_POPUP_DIALOG_HTML
    );
  },
};
