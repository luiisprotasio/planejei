import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Only Chromium has it, and TypeScript does not know it. */
type InstallEvent = Event & { prompt(): Promise<unknown> };

declare global {
  interface Window {
    /** Kept by index.html: the browser may send it before this file runs. */
    installEvent?: InstallEvent | null;
  }
}

/** "button" installs from here. In the others the person does it in the menus of the browser. */
export type Way = "button" | "android" | "android-app" | "ios" | "ios-app";

const SEEN_KEY = "planejei.install";
// Time for the browser to offer the button before the steps take its place.
const WAIT = 1500;

/** The phone, or null. The "-app" ones are the browsers inside other apps, which cannot install. */
export function phoneOf(userAgent: string, touchPoints: number): Exclude<Way, "button"> | null {
  if (/Android/.test(userAgent)) return /; wv\)/.test(userAgent) ? "android-app" : "android";
  // The iPad says that it is a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) {
    return /Safari\//.test(userAgent) ? "ios" : "ios-app";
  }
  return null;
}

function isInstalled() {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function wayNow(): Way | null {
  const phone = phoneOf(navigator.userAgent, navigator.maxTouchPoints);
  if (phone === null || isInstalled()) return null;
  return phone === "android" && window.installEvent ? "button" : phone;
}

function subscribe(onChange: () => void) {
  window.addEventListener("planejei:install", onChange);
  return () => window.removeEventListener("planejei:install", onChange);
}

function wasSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    // Without storage it would come back at every visit.
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "seen");
  } catch {
    // Storage is blocked or full: wasSeen() deals with the first, `closed` with the second.
  }
}

/** The window opens by itself once, when `ready`; after that, only when the person asks. */
export function useInstall(ready: boolean) {
  const [installed, setInstalled] = useState(false);
  const offered = useSyncExternalStore(subscribe, wayNow);
  const way = installed ? null : offered;
  const [open, setOpen] = useState(false);
  // For when the storage is full and cannot keep the answer.
  const closed = useRef(false);

  useEffect(() => {
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);

  useEffect(() => {
    if (!ready || way === null || closed.current || wasSeen()) return;
    const timer = setTimeout(() => setOpen(true), way === "android" ? WAIT : 0);
    return () => clearTimeout(timer);
  }, [ready, way]);

  function close() {
    closed.current = true;
    markSeen();
    setOpen(false);
  }

  function install() {
    const event = window.installEvent;
    // It works only once. If the person gives up, the browser may send another.
    window.installEvent = null;
    close();
    void event?.prompt().catch(() => {});
    window.dispatchEvent(new Event("planejei:install"));
  }

  return { way, open: open && way !== null, show: () => setOpen(true), close, install };
}
