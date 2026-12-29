import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

let systemIsDark = false;
const listeners = new Set<() => void>();

/** jsdom has no matchMedia, so tests choose the system theme here. */
export function setSystemDark(dark: boolean) {
  systemIsDark = dark;
  listeners.forEach((listener) => listener());
}

beforeEach(() => {
  systemIsDark = false;
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return systemIsDark;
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
