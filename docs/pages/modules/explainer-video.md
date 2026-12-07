---
title: Explainer video and video popups
description: The explainer-video module plays YouTube in a popup; ordinary links can open the same popup.
order: 4
---

# Explainer video and video popups

```html
<div data-module="explainer-video" data-youtube-id="dQw4w9WgXcQ"></div>
```

A video tile with a play button. Clicking it plays the YouTube video in a popup over the page. That one attribute is enough: without a poster, the tile shows YouTube's own still for the video.

| Attribute | Default | Use |
|---|---|---|
| `data-youtube-id` | none | The video to play. Without it, the tile is a looping clip with no play button |
| `data-poster` | YouTube's still | A still image, such as `/images/video-still.jpg` |
| `data-mp4`, `data-webm` | none | A short muted clip that loops in the tile |
| `data-aspect` | `16/9` | The tile's shape |
| `data-max-width` | `1000px` | The tile's widest size |

## Video popups from your own links

Any link to a YouTube video can open the same popup instead of leaving the page. Add `data-video-popup` and keep your own classes:

```html
<a class="button" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" data-video-popup>Watch the video</a>
```

It works for `youtube.com/watch?v=…`, `youtu.be/…` and `youtube.com/embed/…` links. With a modifier key held, or without JavaScript, the link opens YouTube as usual.

## Styling

`.site-video` (the tile), `.site-video-media` (the still or clip), `.site-video-play` (the play button, its triangle in the site's primary colour) and `.site-video-dialog`, `.site-video-dialog-close`, `.site-video-dialog-frame` (the popup).
