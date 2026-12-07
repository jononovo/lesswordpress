/**
 * The arrows of a carousel on a site page. A page marks the element that
 * holds the slides with `data-carousel`:
 *
 *   <div class="quotes" data-carousel>
 *     <figure>…</figure> <figure>…</figure> <figure>…</figure> <figure>…</figure>
 *   </div>
 *
 * and the renderer wraps that element in a `.site-carousel` with a previous
 * and a next arrow. The slides scroll with the browser's own scroll
 * snapping (`styles.base.css`), so they also swipe on phones and scroll on
 * a trackpad; `site-assets/site-carousel.js` moves them one slide per
 * arrow click.
 */
type SlideDirection = "previous" | "next";

const ARROW_PATHS: Record<SlideDirection, string> = {
  previous: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
};

const ARROW_LABELS: Record<SlideDirection, string> = {
  previous: "Previous slide",
  next: "Next slide",
};

/** The slides element's HTML, wrapped with the two arrows. */
export function wrapInSiteCarousel(slidesElementHtml: string): string {
  return `<div class="site-carousel">${carouselArrow("previous")}${slidesElementHtml}${carouselArrow("next")}</div>`;
}

function carouselArrow(direction: SlideDirection): string {
  return (
    `<button type="button" class="site-carousel-${direction}" aria-label="${ARROW_LABELS[direction]}">` +
    `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">` +
    `<path d="${ARROW_PATHS[direction]}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>` +
    `</svg></button>`
  );
}
