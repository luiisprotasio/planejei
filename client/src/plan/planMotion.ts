import { animate, duration, reducedMotion } from "../subjects/motion.ts";

/*
 * The plan changes at once, and the focus with it. So this looks at the screen right before the change, and
 * when it is ready takes each thing from its old place to the new one. The suggestions move by themselves.
 */

const ROW = "[data-code]";
const WARNING = ".warning";
const FADE = [{ opacity: 0 }, { opacity: 1 }];

type Item = { rect: DOMRect | null; warned: boolean };
type Look = { origin: DOMRect | null; items: Map<Element, Item> };
type Offset = { x: number; y: number };

const running = new WeakMap<Element, Animation[]>();

/** Call it before the change, and what it returns right after. Without `slides`, what changed only fades. */
export function watchPlan(page: Element, slides: boolean) {
  const settle = safely(() => watch(page, slides));
  return () => safely(() => settle?.());
}

/** A failure here must never stop the plan from being saved, the screen from changing or the focus from moving. */
function safely<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch (error) {
    console.error(error);
  }
}

function watch(page: Element, slides: boolean) {
  const list = page.querySelector(".semesters-list");
  if (!list) return;
  const measured = slides && !reducedMotion();
  const before = look(list, measured);
  const numbers = new Map([...page.querySelectorAll("[data-number]")].map((item) => [item, item.textContent]));
  const scene = sceneOf(page);

  return () => {
    // What was read above includes the way already gone, so a new slide starts from there.
    running.get(list)?.forEach((animation) => animation.cancel());
    const started: Animation[] = [];
    running.set(list, started);
    settle(before, look(list, measured), slides, started);

    for (const [item, text] of numbers) if (item.textContent !== text) fade(item, "--fast");
    const next = sceneOf(page);
    if (!next || next === scene) return;
    const status = page.querySelector(".plan-status")!;
    fade(status, "--base");
    if (next === "finished" && !reducedMotion()) jump(status.querySelector("img")!);
  };
}

const sceneOf = (page: Element) => page.querySelector<HTMLElement>(".plan-status")?.dataset.scene;

function look(list: Element, measured: boolean): Look {
  const items = new Map<Element, Item>();
  const see = (element: Element, visible: boolean, warning: string) =>
    items.set(element, {
      rect: measured && visible ? element.getBoundingClientRect() : null,
      warned: element.querySelector(warning) !== null,
    });
  for (const panel of list.children) {
    const { open } = panel as HTMLDetailsElement;
    see(panel, true, `:scope > summary > ${WARNING}`);
    // The subjects, and what is under them.
    for (const item of panel.querySelectorAll(`${ROW}, :scope > :is(.quiet, .picker)`)) see(item, open, WARNING);
  }
  return { origin: measured ? list.getBoundingClientRect() : null, items };
}

/** Adds to `started` one by one, so the next change can cancel them even if this one stops halfway. */
function settle(before: Look, after: Look, slides: boolean, started: Animation[]) {
  const run = (...args: Parameters<typeof animate>) => {
    const animation = animate(...args);
    if (animation) started.push(animation);
  };
  const base = duration("--base");
  // All together, never in turn: another course may bring many.
  const warn = (element: Element, isPanel: boolean) => {
    const warning = element.querySelector(isPanel ? `:scope > summary > ${WARNING}` : WARNING)!;
    const frames = slides ? entering({ translate: "0 4px" }, { translate: "0 0" }) : FADE;
    run(warning, frames, "--ease-out", { duration: base });
  };
  const slide = { duration: base * 1.25 };
  const gone = [...before.items].filter(([element]) => !element.isConnected);
  const shifts = new Map<Element, Offset>();

  for (const [element, { rect, warned }] of after.items) {
    const panel = element.closest(".semester")!;
    const isPanel = element === panel;
    const own = before.items.get(element);
    // A new semester brings its content along, and a closed one hides it.
    if (!isPanel && (!before.items.has(panel) || !(panel as HTMLDetailsElement).open)) continue;

    if (own) {
      const offset = way(before, own.rect, after, rect);
      const shift = shifts.get(panel) ?? { x: 0, y: 0 };
      if (offset && rect && (onScreen(own.rect!) || onScreen(rect))) {
        if (isPanel) shifts.set(panel, offset);
        const from = isPanel ? offset : { x: offset.x - shift.x, y: offset.y - shift.y };
        if (from.x !== 0 || from.y !== 0) {
          run(element, [{ translate: pixels(from) }, { translate: "0px 0px" }], "--ease-in-out", slide);
        }
      }
      if (warned && !own.warned) warn(element, isPanel);
      continue;
    }

    if (isPanel) {
      run(element, entering({ translate: "0 8px" }, { translate: "0 0" }), "--ease-out", { duration: base });
      continue;
    }

    // The same subject that left another semester, or a new one.
    const code = element.getAttribute("data-code");
    const old = code ? gone.findIndex(([other]) => other.getAttribute("data-code") === code) : -1;
    const [, from] = old >= 0 ? gone.splice(old, 1)[0]! : [];
    const offset = from && way(before, from.rect, after, rect);
    if (offset && before.items.get(panel)!.rect && wasOpen(before, panel)) {
      const shift = shifts.get(panel) ?? { x: 0, y: 0 };
      // From farther than one screen it would only be a blur.
      const start = { x: offset.x - shift.x, y: within(offset.y, innerHeight) - shift.y };
      const over = { zIndex: 1, background: "var(--bg)" };
      run(
        element,
        [
          { translate: pixels(start), ...over },
          { translate: "0px 0px", ...over },
        ],
        "--ease-in-out",
        slide,
      );
      run(panel, [{ zIndex: 1 }, { zIndex: 1 }], "--ease-in-out", slide);
      if (warned && !from.warned) warn(element, false);
    } else {
      run(element, entering({ scale: 0.97 }, { scale: 1 }), "--ease-out", { duration: base });
    }
  }
}

/** From the old place to the new one, counted from the list, which what is above may push. */
function way(before: Look, from: DOMRect | null, after: Look, to: DOMRect | null): Offset | null {
  if (!from || !to || !before.origin || !after.origin) return null;
  return {
    x: from.left - before.origin.left - (to.left - after.origin.left),
    y: from.top - before.origin.top - (to.top - after.origin.top),
  };
}

/** The items of a closed semester have no place. The button is always there. */
const wasOpen = (before: Look, panel: Element) => before.items.get(panel.querySelector(":scope > .quiet")!)?.rect != null;
const onScreen = ({ top, bottom }: DOMRect) => bottom > 0 && top < innerHeight;
const within = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const pixels = ({ x, y }: Offset) => `${x}px ${y}px`;

function entering(from: Keyframe, to: Keyframe): Keyframe[] {
  return reducedMotion()
    ? FADE
    : [
        { opacity: 0, ...from },
        { opacity: 1, ...to },
      ];
}

function fade(element: Element, time: "--fast" | "--base") {
  animate(element, FADE, "--ease-out", { duration: duration(time) });
}

/** One jump, never when the page opens: it slows down on the way up, and comes down as it went. */
function jump(image: Element) {
  animate(image, [{ translate: "0 0" }, { translate: "0 -20px" }], "--ease-out", {
    duration: duration("--base"),
    iterations: 2,
    direction: "alternate",
  });
}
