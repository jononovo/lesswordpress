/*
 * Carousel arrows. The renderer wraps an element marked `data-carousel` in
 * a `.site-carousel` with a previous and a next button. Each moves the
 * slides one slide; after the last slide "next" goes back to the first,
 * and before the first "previous" goes to the last. Without this script
 * the slides still scroll and swipe.
 */
for (const carousel of document.querySelectorAll(".site-carousel")) {
  carousel
    .querySelector(":scope > .site-carousel-previous")
    ?.addEventListener("click", () => scrollOneSlide(carousel, "previous"));
  carousel
    .querySelector(":scope > .site-carousel-next")
    ?.addEventListener("click", () => scrollOneSlide(carousel, "next"));
}

/**
 * @param {Element} carousel
 * @param {"previous" | "next"} direction
 */
function scrollOneSlide(carousel, direction) {
  const slides = carousel.querySelector(":scope > [data-carousel]");
  if (!slides) return;
  const lastPosition = slides.scrollWidth - slides.clientWidth;
  if (direction === "next" && slides.scrollLeft >= lastPosition - 1) {
    slides.scrollTo({ left: 0 });
    return;
  }
  if (direction === "previous" && slides.scrollLeft <= 1) {
    slides.scrollTo({ left: lastPosition });
    return;
  }
  const firstSlide = slides.firstElementChild;
  const slideWidth = firstSlide instanceof HTMLElement ? firstSlide.offsetWidth : 0;
  const gap = parseFloat(getComputedStyle(slides).columnGap) || 0;
  slides.scrollBy({ left: (direction === "next" ? 1 : -1) * (slideWidth + gap) });
}
