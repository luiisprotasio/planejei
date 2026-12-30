import { animate, duration, reducedMotion } from "../subjects/motion.ts";

/*
 * The plan changes at once, and the focus with it. So this looks at the board right before the change, and
 * when it is ready takes each card from its old place to the new one. The arrows come back after them.
 */

/** In milliseconds: the longest way on the board. */
const LONGEST = 480;
const FADE = [{ opacity: 0 }, { opacity: 1 }];

type Card = { code: string; rect: DOMRect | null; warned: boolean };

const running = new WeakMap<Element, Animation[]>();

/** Call it before the change, and what it returns right after. Without `slides`, what changed only fades. */
export function watchPlan(view: Element, slides: boolean) {
  const settle = safely(() => watch(view, slides));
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

const sceneOf = (view: Element) => view.querySelector<HTMLElement>(".plan-status")?.dataset.scene;

/** Places are counted from the board, so scrolling and what is above it do not count. */
function look(view: Element, measured: boolean) {
  const board = view.querySelector(".board, .ml-list, .plan-map")!;
  const origin = measured ? board.getBoundingClientRect() : null;
  const cards = new Map<Element, Card>();
  for (const subject of board.querySelectorAll<HTMLElement>("[data-subject]")) {
    // On the phone list, the whole row moves, with its grip.
    const element = subject.closest<HTMLElement>(".ml-row") ?? subject;
    const rect = origin ? element.getBoundingClientRect() : null;
    cards.set(element, {
      code: subject.dataset.subject!,
      rect: rect && ({ left: rect.left - origin!.left, top: rect.top - origin!.top } as DOMRect),
      warned: element.querySelector(".warning") !== null,
    });
  }
  return { board, cards, columns: new Set(board.querySelectorAll("[data-column]")) };
}

function watch(view: Element, slides: boolean) {
  const measured = slides && !reducedMotion();
  const before = look(view, measured);
  const numbers = new Map([...view.querySelectorAll("[data-number]")].map((item) => [item, item.textContent]));
  const scene = sceneOf(view);

  return () => {
    running.get(view)?.forEach((animation) => animation.cancel());
    const started: Animation[] = [];
    running.set(view, started);
    // One by one, so the next change can cancel them even if this one stops halfway.
    const run = (...args: Parameters<typeof animate>) => {
      const animation = animate(...args);
      if (animation) started.push(animation);
    };
    settle(before, look(view, measured), run);

    for (const [item, text] of numbers) {
      if (item.textContent !== text) run(item, FADE, "--ease-out", { duration: duration("--fast") });
    }
    const next = sceneOf(view);
    if (!next || next === scene) return;
    const status = view.querySelector(".plan-status")!;
    run(status, FADE, "--ease-out", { duration: duration("--base") });
    if (!reducedMotion()) {
      // One jump, never when the page opens.
      run(status.querySelector("img")!, [{ translate: "0 0" }, { translate: "0 -20px" }], "--ease-out", {
        duration: duration("--base"),
        iterations: 2,
        direction: "alternate",
      });
    }
  };
}

type Look = ReturnType<typeof look>;

function settle(before: Look, after: Look, run: (...args: Parameters<typeof animate>) => void) {
  const base = duration("--base");
  const slide = Math.min(LONGEST, base * 2);
  const still = reducedMotion();
  const gone = [...before.cards].filter(([element]) => !element.isConnected).map(([, card]) => card);
  let slid = false;

  for (const column of after.columns) {
    if (!before.columns.has(column)) run(column, FADE, "--ease-out", { duration: base });
  }

  for (const [element, { code, rect, warned }] of after.cards) {
    let old = before.cards.get(element);
    // In another column it is another element.
    if (old?.code !== code) {
      const index = gone.findIndex((card) => card.code === code);
      old = index < 0 ? undefined : gone.splice(index, 1)[0];
    }
    if (!old) {
      const frames = still
        ? FADE
        : [
            { opacity: 0, scale: 0.97 },
            { opacity: 1, scale: 1 },
          ];
      run(element, frames, "--ease-out", { duration: base });
      continue;
    }
    if (warned && !old.warned) run(element.querySelector(".warning")!, FADE, "--ease-out", { duration: base });
    if (!rect || !old.rect) continue;
    const x = old.rect.left - rect.left;
    const y = old.rect.top - rect.top;
    if (x === 0 && y === 0) continue;
    // On a phone it may come from more than a screen away: then it only fades in.
    if (!after.board.matches(".board") && Math.abs(y) > window.innerHeight) {
      run(element, FADE, "--ease-out", { duration: base });
      continue;
    }
    slid = true;
    const over = { zIndex: 3 };
    run(
      element,
      [
        { translate: `${x}px ${y}px`, ...over },
        { translate: "0px 0px", ...over },
      ],
      "--ease-in-out",
      { duration: slide },
    );
  }

  // The arrows already point to where the cards will stop, so they wait.
  const arrows = after.board.querySelector("svg.arrows");
  if (slid && arrows) {
    const total = slide + base;
    run(arrows, [{ opacity: 0 }, { opacity: 0, offset: slide / total }, { opacity: 1 }], "--ease-out", {
      duration: total,
    });
  }
}
