/**
 * YouTube addresses for the video block (the `explainer-video` module) and
 * video popup links (`data-video-popup`). The renderer uses the still's
 * address when it draws a video block; `site-video.js` uses the others in
 * the browser. A YouTube video id is 11 letters, digits, `-` or `_`.
 */
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * The video id in a YouTube link (`youtube.com/watch?v=…`, `youtu.be/…`,
 * `youtube.com/embed/…`), or null for anything else.
 * @param {string} url
 * @returns {string | null}
 */
export function youtubeIdFromUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(www|m)\./, "");
  let id = null;
  if (host === "youtu.be") {
    id = parsed.pathname.slice(1);
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parsed.pathname === "/watch") id = parsed.searchParams.get("v");
    else if (parsed.pathname.startsWith("/embed/")) id = parsed.pathname.slice("/embed/".length);
  }
  return id && YOUTUBE_ID_RE.test(id) ? id : null;
}

/**
 * The player the popup embeds. It starts playing as soon as the popup opens.
 * @param {string} youtubeId
 * @returns {string}
 */
export function youtubeEmbedUrl(youtubeId) {
  return `https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`;
}

/**
 * YouTube's own still for a video, shown when a video block has no poster.
 * @param {string} youtubeId
 * @returns {string}
 */
export function youtubeThumbnailUrl(youtubeId) {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}
