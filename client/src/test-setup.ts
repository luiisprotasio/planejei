import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

let systemIsDark = false;
let screenIsNarrow = false;
const listeners = new Set<() => void>();

/** jsdom has no matchMedia, so tests choose the system theme and the screen width here. */
export function setSystemDark(dark: boolean) {
  systemIsDark = dark;
  listeners.forEach((listener) => listener());
}

export function setNarrowScreen(narrow: boolean) {
  screenIsNarrow = narrow;
  listeners.forEach((listener) => listener());
}

// jsdom has no modal dialogs. In the browser, showModal also holds the focus and closes with Escape.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

beforeEach(() => {
  systemIsDark = false;
  screenIsNarrow = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("max-width") ? screenIsNarrow : systemIsDark;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  location.hash = "";
  delete document.documentElement.dataset.theme;
});
