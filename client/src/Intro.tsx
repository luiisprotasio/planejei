import { useLayoutEffect, useRef } from "react";
import logoDark from "../../brand/planejei-logo-dark.svg";
import logoLight from "../../brand/planejei-logo-light.svg";
import { easing, enter } from "./screen.ts";
import { duration, reducedMotion } from "./subjects/motion.ts";
import type { Theme } from "./theme.ts";

const KEY = "planejei.visit";
// In milliseconds, from docs/design/fluxo.html.
const TAKEOFF = 2150;
// Longer than everything: whatever happens, the site appears.
const LIMIT = 4000;

export function introIsDue() {
  try {
    if (sessionStorage.getItem(KEY)) return false;
  } catch {
    // Storage is blocked: each load is a new visit.
  }
  return !reducedMotion();
}

/** For every visit, even one that starts at another screen. */
export function startVisit() {
  try {
    if (!sessionStorage.getItem(KEY)) sessionStorage.setItem(KEY, "started");
  } catch {
    // Storage is blocked: the opening plays again on the next load.
  }
}

/** Covers the site, which is ready below. It must come before the header: styles.css hides that logo meanwhile. */
export function Intro({ theme, onEnd }: { theme: Theme; onEnd(): void }) {
  const cover = useRef<HTMLDivElement>(null);
  const skip = useRef(() => {});

  useLayoutEffect(() => {
    const stop = play(cover.current!, onEnd);
    skip.current = () => {
      stop();
      onEnd();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // The others, such as Tab and the shortcuts of the browser, still do their work.
      if (event.key === "Enter" || event.key === " ") event.preventDefault();
      skip.current();
    };
    window.addEventListener("keydown", onKeyDown);
    const width = window.innerWidth;
    const onResize = () => {
      // On a phone the height alone changes by itself: the bars of the browser, an installed app that opens.
      if (window.innerWidth !== width) skip.current();
    };
    // The place of the logo in the header changes with these.
    window.addEventListener("scroll", skip.current);
    window.addEventListener("resize", onResize);
    // Back and forward: the other screen must not come in under the curtain.
    window.addEventListener("hashchange", skip.current);
    const { current } = skip;
    return () => {
      stop();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", current);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("hashchange", current);
    };
  }, []);

  return (
    // A click, not a press: the end of the touch would reach what is below.
    <div ref={cover} className="intro" aria-hidden="true" onClick={() => skip.current()}>
      <div className="intro-curtain" />
      <div className="intro-logo">
        {/* The same file as in the header, without the graph, which is drawn on top. */}
        <img src={theme === "dark" ? logoDark : logoLight} alt="" width="479" height="118" />
        <svg viewBox="0 0 479 118">
          <g transform="translate(0 6)">
            <path pathLength="1" d="M16 56L42 82" />
            <path pathLength="1" d="M42 82L82 24" />
            <circle cx="16" cy="56" r="13" />
            <circle cx="42" cy="82" r="13" />
            <circle cx="82" cy="24" r="17" />
          </g>
        </svg>
      </div>
    </div>
  );
}

/** Returns what stops it and leaves the site as if it had not played. */
function play(cover: HTMLElement, onEnd: () => void) {
  const playing: Animation[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const stop = () => {
    timers.forEach(clearTimeout);
    playing.forEach((animation) => animation.cancel());
  };
  const attempt = (work: () => void) => {
    try {
      work();
    } catch (error) {
      console.error(error);
      stop();
      onEnd();
    }
  };

  attempt(() => {
    const soft = easing("--ease-screen");
    const even = easing("--ease-intro");
    const go = (element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = element.animate(keyframes, { fill: "both", easing: soft, ...options });
      playing.push(animation);
      return animation;
    };

    const logo = cover.querySelector<HTMLElement>(".intro-logo")!;
    const name = logo.querySelector("img")!;
    const [firstLine, secondLine] = logo.querySelectorAll("path");
    const [first, second, third] = logo.querySelectorAll("circle");
    const { width, height } = cover.getBoundingClientRect();
    const own = logo.getBoundingClientRect();
    const unit = own.width / 479;
    const big = 1.5;
    const at = (x: number, y: number, scale: number) => `translate(${x}px, ${y}px) scale(${scale})`;
    // The graph alone in the middle, then the whole logo, then its place in the header.
    const alone = at(width / 2 - 49 * unit * big, height / 2 - 59 * unit * big, big);
    const whole = at((width - own.width) / 2, (height - own.height) / 2, 1);

    const pop = [{ transform: "scale(0)" }, { transform: "scale(1.18)", offset: 0.6 }, { transform: "scale(1)" }];
    const draw = [
      { strokeDasharray: "1 2", strokeDashoffset: 1, opacity: 0 },
      { opacity: 1, offset: 0.05 },
      { strokeDasharray: "1 2", strokeDashoffset: 0, opacity: 1 },
    ];
    // The name starts at 119 of the 479 of the logo.
    const reveal = [
      { clipPath: "inset(-10% 75.2% -10% 24.8%)", opacity: 0 },
      { clipPath: "inset(-10% -3% -10% 24.8%)", opacity: 1 },
    ];

    go(first!, pop, { delay: 100, duration: 360 });
    go(firstLine!, draw, { delay: 300, duration: 300, easing: even });
    go(second!, pop, { delay: 520, duration: 360 });
    go(secondLine!, draw, { delay: 700, duration: 420, easing: even });
    go(third!, pop, { delay: 1020, duration: 460 });
    go(logo, [{ transform: alone }, { transform: whole }], { delay: 1200, duration: 700, easing: even });
    go(name, reveal, { delay: 1250, duration: 650, easing: even });

    const takeOff = () => {
      // Only now: the font may have changed the header.
      const to = document.querySelector(".header-logo img")!.getBoundingClientRect();
      const home = at(to.left, to.top, to.width / own.width);
      go(cover.querySelector(".intro-curtain")!, [{ opacity: 1 }, { opacity: 0 }], {
        delay: 150,
        duration: 500,
        easing: "ease",
      });
      enter(document.querySelectorAll("main :is(.opening-text > *, .opening-scene)"), "0 14px", playing, 300);
      go(logo, [{ transform: whole }, { transform: home }], { duration: 650, easing: even }).onfinish = () =>
        attempt(land);
    };
    // The browser draws a shrunk logo a little bolder than the one of the header, so one fades into the other.
    const land = () => {
      cover.dataset.landed = "";
      go(logo, [{ opacity: 1 }, { opacity: 0 }], { duration: duration("--fast"), easing: "ease" }).onfinish = () => {
        // The text is still entering: it goes on.
        playing.length = 0;
        onEnd();
      };
    };
    timers.push(
      setTimeout(() => attempt(takeOff), TAKEOFF),
      setTimeout(() => {
        stop();
        onEnd();
      }, LIMIT),
    );
  });

  return stop;
}
