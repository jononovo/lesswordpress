import { youtubeEmbedUrl, youtubeIdFromUrl } from "./youtube-video-addresses.js";

/*
 * The video popup: a native <dialog class="site-video-dialog"> that plays a
 * YouTube video over the page. A video block (the `explainer-video`
 * module) opens the popup that follows its play button; a link marked
 * `data-video-popup` opens the page's own popup, the last one in the site
 * shell. Closing the popup (×, ESC, or a click outside the video) stops
 * the video.
 */
for (const dialog of document.querySelectorAll("dialog.site-video-dialog")) {
  if (!(dialog instanceof HTMLDialogElement)) continue;
  dialog.addEventListener("close", () => dialog.querySelector(".site-video-dialog-frame")?.replaceChildren());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

for (const playButton of document.querySelectorAll(".site-video-button")) {
  playButton.addEventListener("click", () => {
    const youtubeId = playButton.getAttribute("data-youtube-id");
    const dialog = playButton.nextElementSibling;
    if (youtubeId && dialog instanceof HTMLDialogElement) openVideoPopup(dialog, youtubeId);
  });
}

/*
 * A site's own link can play a YouTube video in the popup instead of
 * leaving the page. Without JavaScript, for a link that isn't a YouTube
 * video, or for a click that opens a new tab (modifier keys, middle
 * button), it stays a plain link.
 */
const pageVideoPopup = document.querySelector(".site-shell > dialog.site-video-dialog:last-child");
document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest("a[data-video-popup]") : null;
  if (!(link instanceof HTMLAnchorElement) || !(pageVideoPopup instanceof HTMLDialogElement)) return;
  const youtubeId = youtubeIdFromUrl(link.href);
  if (!youtubeId) return;
  event.preventDefault();
  openVideoPopup(pageVideoPopup, youtubeId);
});

/**
 * Puts the video's player in the popup and opens it.
 * @param {HTMLDialogElement} dialog
 * @param {string} youtubeId
 */
function openVideoPopup(dialog, youtubeId) {
  const player = document.createElement("iframe");
  player.src = youtubeEmbedUrl(youtubeId);
  player.title = "Video";
  player.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
  player.allowFullscreen = true;
  dialog.querySelector(".site-video-dialog-frame")?.replaceChildren(player);
  if (!dialog.open) dialog.showModal();
}
