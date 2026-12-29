import { useLayoutEffect, useState, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const KEY = "planejei.theme";
const DARK = "(prefers-color-scheme: dark)";

function loadChoice(): Theme | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    return null;
  }
}

function saveChoice(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked or full: the choice lasts until the page closes.
  }
}

function subscribe(onChange: () => void) {
  const query = matchMedia(DARK);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Follows the system until the person chooses. index.html applies the same rule before React. */
export function useTheme() {
  const system: Theme = useSyncExternalStore(subscribe, () => matchMedia(DARK).matches) ? "dark" : "light";
  const [choice, setChoice] = useState(loadChoice);
  const theme = choice ?? system;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setChoice(next);
    saveChoice(next);
  }

  return { theme, toggleTheme };
}
