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

// jsdom has no modal dialogs. As in the browser, the focus enters the dialog and goes back when it closes.
// The browser also holds the focus inside and closes with Escape.
const openers = new WeakMap<HTMLDialogElement, Element | null>();
HTMLDialogElement.prototype.showModal = function () {
  openers.set(this, document.activeElement);
  this.open = true;
  this.querySelector("button")?.focus();
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  const opener = openers.get(this);
  if (opener instanceof HTMLElement) opener.focus();
};

beforeEach(() => {
  systemIsDark = false;
  screenIsNarrow = false;
  // The opening has its own tests. In the others, the visit has already begun.
  sessionStorage.setItem("planejei.visit", "started");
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
  sessionStorage.clear();
  location.hash = "";
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.themeFade;
});
