import { useLayoutEffect, useState, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const KEY = "planejei.theme";
// A little longer than --base in styles.css.
const FADE = 300;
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
    const { dataset } = document.documentElement;
    if (dataset.theme === theme) return;
    dataset.theme = theme;
    // Only during the change, so opening the page never fades. See styles.css.
    dataset.themeFade = "";
    const timer = setTimeout(() => delete dataset.themeFade, FADE);
    return () => clearTimeout(timer);
  }, [theme]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setChoice(next);
    saveChoice(next);
  }

  return { theme, toggleTheme };
}
