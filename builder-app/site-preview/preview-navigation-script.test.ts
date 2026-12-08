// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { addPreviewNavigationScript, previewLinkHrefIn } from "./preview-navigation-script";

const postedMessages: unknown[] = [];

beforeAll(() => {
  vi.spyOn(window.parent, "postMessage").mockImplementation((message: unknown) => void postedMessages.push(message));
  addPreviewNavigationScript(document);
  // The preview's frame runs the script the page carries; the test runs that same text here.
  new Function(document.head.querySelector("script")!.textContent!)();
});

function clickOn(element: Element, button = 0) {
  const click = new MouseEvent("click", { bubbles: true, cancelable: true, button });
  element.dispatchEvent(click);
  return click;
}

describe("links in a preview page", () => {
  it("sends a clicked link to the builder, and keeps the frame where it is", () => {
    document.body.innerHTML = '<a href="contact"><span>Get in touch</span></a>';
    const click = clickOn(document.querySelector("span")!);
    expect(click.defaultPrevented).toBe(true);
    expect(previewLinkHrefIn(postedMessages.at(-1))).toBe("contact");
  });

  it("leaves a click to the page's own script when that script handled it, as a video popup link's does", () => {
    document.body.innerHTML = '<a href="https://youtu.be/aqz-KE-bpKQ" data-video-popup>Watch</a>';
    const openVideoPopup = (clickEvent: Event) => clickEvent.preventDefault();
    document.addEventListener("click", openVideoPopup);
    const messageCount = postedMessages.length;
    clickOn(document.querySelector("a")!);
    clickOn(document.querySelector("a")!, 1);
    document.removeEventListener("click", openVideoPopup);
    expect(postedMessages).toHaveLength(messageCount);
  });

  it("scrolls to a place on the same page without asking the builder", () => {
    document.body.innerHTML = '<a href="#our%20team">Our team</a><h2 id="our team">Our team</h2>';
    const scrollIntoView = vi.fn();
    document.getElementById("our team")!.scrollIntoView = scrollIntoView;
    const messageCount = postedMessages.length;
    const click = clickOn(document.querySelector("a")!);
    expect(click.defaultPrevented).toBe(true);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(postedMessages).toHaveLength(messageCount);
  });
});

describe("messages from the preview's frame", () => {
  it("reads only a link message with its link", () => {
    document.body.innerHTML = '<a href="/about">About</a>';
    clickOn(document.querySelector("a")!);
    const linkMessage = postedMessages.at(-1) as Record<string, unknown>;
    expect(previewLinkHrefIn(linkMessage)).toBe("/about");
    expect(previewLinkHrefIn({ ...linkMessage, type: "another-kind" })).toBeNull();
    expect(previewLinkHrefIn({ ...linkMessage, href: 42 })).toBeNull();
    expect(previewLinkHrefIn("/about")).toBeNull();
    expect(previewLinkHrefIn(null)).toBeNull();
  });
});
