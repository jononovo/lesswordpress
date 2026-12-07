/**
 * The popup that plays a YouTube video over the page, shared by the
 * `explainer-video` block and `data-video-popup` links: a native `<dialog>`,
 * so the browser handles ESC, focus and scroll locking. Every page has one
 * at the end of the site shell, for popup links, and every video block its
 * own. `site-assets/site-video.js` puts the player in it and opens it; the
 * × button, ESC or a click outside the video closes it and stops the
 * video. Styled by `.site-video-dialog*` in the shared `styles.base.css`.
 */
export const VIDEO_POPUP_DIALOG_HTML =
  `<dialog class="site-video-dialog">` +
  `<form method="dialog" class="site-video-dialog-close-form">` +
  `<button type="submit" class="site-video-dialog-close" aria-label="Close video">×</button>` +
  `</form>` +
  `<div class="site-video-dialog-frame"></div>` +
  `</dialog>`;
