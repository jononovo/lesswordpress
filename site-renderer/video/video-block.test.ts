/**
 * The video block and video popup links:
 * - with only `data-youtube-id`, the block shows YouTube's own still;
 * - a poster the site gives still wins;
 * - the look comes from classes a site can restyle, not inline styles;
 * - popup links recognise the usual YouTube addresses and nothing else.
 */
import { describe, expect, it } from "vitest";
import { createInMemorySiteFolder } from "../in-memory-site-folder";
import { explainerVideo } from "../modules/explainer-video";
import { openSiteToRender } from "../site-config";
import { youtubeIdFromUrl, youtubeThumbnailUrl } from "../site-assets/youtube-video-addresses.js";

async function renderBlock(attrs: Record<string, string>): Promise<string> {
  const site = await openSiteToRender(createInMemorySiteFolder({}));
  return explainerVideo.renderHtml(attrs, { site, pagePath: "index" });
}

describe("video block", () => {
  it("shows YouTube's own still when the block has no poster", async () => {
    const html = await renderBlock({ youtubeId: "v-K4tYdW6O8" });
    expect(html).toContain(`poster="${youtubeThumbnailUrl("v-K4tYdW6O8")}"`);
    expect(youtubeThumbnailUrl("v-K4tYdW6O8")).toBe("https://i.ytimg.com/vi/v-K4tYdW6O8/hqdefault.jpg");
  });

  it("keeps a poster the site gives", async () => {
    expect(await renderBlock({ youtubeId: "v-K4tYdW6O8", poster: "/images/still.jpg" })).toContain(
      'poster="/images/still.jpg"',
    );
  });

  it("takes its look from classes, leaving only size and shape inline", async () => {
    const html = await renderBlock({ youtubeId: "v-K4tYdW6O8", aspect: "4/3", maxWidth: "640px" });
    expect(html).toContain('class="site-video site-video-button"');
    expect(html).toContain('class="site-video-play"');
    expect(html).toContain('class="site-video-dialog"');
    expect(html).toContain('style="aspect-ratio:4/3;max-width:640px"');
    expect(html).not.toContain("border-radius");
  });

  it("gives the play button the video for the popup", async () => {
    expect(await renderBlock({ youtubeId: "v-K4tYdW6O8" })).toMatch(
      /<button type="button" class="site-video site-video-button"[^>]* data-youtube-id="v-K4tYdW6O8">.*<\/button><dialog class="site-video-dialog">/,
    );
  });

  it("is a plain looping tile without a video to play", async () => {
    const html = await renderBlock({ mp4: "/images/loop.mp4" });
    expect(html).toBe(
      '<div class="site-video" style="aspect-ratio:16/9;max-width:1000px">' +
        '<video class="site-video-media" autoplay loop muted playsinline><source src="/images/loop.mp4" type="video/mp4"></video></div>',
    );
  });
});

describe("video popup links", () => {
  it("find the video in the usual YouTube addresses", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=v-K4tYdW6O8",
      "https://m.youtube.com/watch?v=v-K4tYdW6O8&t=10s",
      "https://youtu.be/v-K4tYdW6O8",
      "https://www.youtube.com/embed/v-K4tYdW6O8",
    ]) {
      expect(youtubeIdFromUrl(url)).toBe("v-K4tYdW6O8");
    }
  });

  it("leave other links alone", () => {
    for (const url of [
      "https://vimeo.com/123456",
      "https://www.youtube.com/channel/UCkmsiNfz3SnmNCUJv4P5YUA",
      "https://www.youtube.com/watch?v=not-an-id",
      "/downloads/guide.pdf",
    ]) {
      expect(youtubeIdFromUrl(url)).toBeNull();
    }
  });
});
