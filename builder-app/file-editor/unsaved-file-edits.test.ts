// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepUnsavedFileEdits, readUnsavedFileEdits } from "./unsaved-file-edits";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("unsaved file edits kept in the browser", () => {
  it("keeps each editor's edits apart and reads them back", () => {
    const siteEdits = new Map([
      ["pages/index.html", "<h1>Unsaved</h1>"],
      ["styles.css", "body { color: red; }"],
    ]);
    keepUnsavedFileEdits("sites/school", siteEdits);
    keepUnsavedFileEdits("master-files", new Map([["_platform/email-config.json", "{}"]]));

    expect(readUnsavedFileEdits("sites/school")).toEqual(siteEdits);
    expect(readUnsavedFileEdits("master-files")).toEqual(new Map([["_platform/email-config.json", "{}"]]));
    expect(readUnsavedFileEdits("sites/other-school")).toEqual(new Map());
  });

  it("leaves nothing behind once the edits are saved or discarded", () => {
    keepUnsavedFileEdits("sites/school", new Map([["pages/index.html", "<h1>Unsaved</h1>"]]));
    keepUnsavedFileEdits("sites/school", new Map());

    expect(localStorage.length).toBe(0);
  });

  it("reads nothing from what can't be read", () => {
    localStorage.setItem("builder.file-editor.unsaved-edits.sites/school", "{ not json");
    expect(readUnsavedFileEdits("sites/school")).toEqual(new Map());
  });

  it("keeps going when the browser won't store the edits", () => {
    const refusedSetItem = vi.fn(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    vi.stubGlobal("localStorage", { setItem: refusedSetItem, removeItem: vi.fn() });

    expect(() => keepUnsavedFileEdits("sites/school", new Map([["pages/index.html", "<h1>Big</h1>"]]))).not.toThrow();
    expect(refusedSetItem).toHaveBeenCalled();
  });
});
