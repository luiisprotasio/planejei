import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { reducedMotion } from "./subjects/motion.ts";

const variable = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The values of styles.css, which element.animate() does not read by itself. */
export const easing = (name: "--ease-screen" | "--ease-intro") => variable(name) || "ease";

function duration(name: "--base" | "--screen") {
  const value = variable(name);
  // The build may write 480ms as .48s.
  return (parseFloat(value) || 0) * (value.endsWith("ms") ? 1 : 1000);
}

/** One right after the other. Each ends visible by itself; `started` is for who needs to stop them before. */
export function enter(items: Iterable<Element>, translate: string, started: Animation[], delay = 0) {
  const from = reducedMotion() ? { opacity: 0 } : { opacity: 0, translate };
  const to = reducedMotion() ? { opacity: 1 } : { opacity: 1, translate: "0 0" };
  const options = { duration: duration("--screen"), easing: easing("--ease-screen"), fill: "backwards" } as const;
  [...items].forEach((item, index) => {
    const animation = item.animate?.([from, to], { ...options, delay: delay + Math.min(index, 6) * 45 });
    if (animation) started.push(animation);
  });
}

/** Starts from where each one is, even if it is still entering. Returns how long it takes. */
function leave(items: Iterable<Element>, translate: string, started: Animation[], time = duration("--base")) {
  const to = reducedMotion() ? { opacity: 0 } : { opacity: 0, translate };
  let moving = false;
  for (const item of items) {
    const animation = item.animate?.([to], { duration: time, easing: easing("--ease-screen"), fill: "forwards" });
    if (!animation) continue;
    started.push(animation);
    moving = true;
  }
  return moving ? time : 0;
}

/** `data-stays` has the names of the screens that share this element: between them it does not move. */
const stays = (item: Element, screen: string) => item.getAttribute("data-stays")?.split(" ").includes(screen) ?? false;
const targetOf = ({ effect }: Animation) => (effect as KeyframeEffect | null | undefined)?.target;

/**
 * Returns the screen to show in `box`: the old one stays until it leaves, and then the wanted one enters.
 * `order` tells to which side they go. `onArrive` runs with the new screen in place, before it is seen.
 */
export function useScreen<T extends string>(
  box: RefObject<HTMLElement | null>,
  wanted: T,
  order: readonly T[],
  onArrive: () => void,
): T {
  const [shown, setShown] = useState(wanted);
  const latest = useRef({ wanted, onArrive });
  const from = useRef<T>(null);
  const running = useRef<Animation[]>([]);
  const staying = useRef(new Set<Element>());
  const changeAt = useRef(0);
  const leaving = wanted !== shown;

  useLayoutEffect(() => {
    latest.current = { wanted, onArrive };
  });

  const items = () => [...(box.current?.children ?? [])];
  const side = (to: T) => Math.sign(order.indexOf(to) - order.indexOf(from.current!));

  // Only `leaving` matters: another choice in the middle changes where it ends, not when.
  useLayoutEffect(() => {
    if (leaving) {
      from.current = shown;
      staying.current = new Set(items().filter((item) => stays(item, wanted)));
      const others = items().filter((item) => !staying.current.has(item));
      const time = safely(() => leave(others, `${side(wanted) * -20}px 0`, running.current)) ?? 0;
      const change = () => setShown(latest.current.wanted);
      if (time === 0) return change();
      changeAt.current = performance.now() + time;
      const timer = setTimeout(change, time);
      return () => clearTimeout(timer);
    }

    if (from.current === null) return;
    // What stays may still be entering, and stopping it now would be a jump.
    const kept = (animation: Animation) => staying.current.has(targetOf(animation)!);
    running.current.filter((animation) => !kept(animation)).forEach((animation) => animation.cancel());
    latest.current.onArrive();
    running.current = running.current.filter(kept);
    const others = items().filter((item) => !staying.current.has(item));
    safely(() => enter(others, `${side(shown) * 28}px 0`, running.current));
    from.current = null;
  }, [leaving]);

  // Another choice in the middle may be a screen without what was staying.
  useLayoutEffect(() => {
    if (!leaving) return;
    const gone = [...staying.current].filter((item) => !stays(item, wanted));
    gone.forEach((item) => staying.current.delete(item));
    const time = Math.max(0, changeAt.current - performance.now());
    safely(() => leave(gone, `${side(wanted) * -20}px 0`, running.current, time));
  }, [leaving, wanted]);

  return shown;
}

/** A failure here must never stop the screen from changing. */
export function safely<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch (error) {
    console.error(error);
  }
}
