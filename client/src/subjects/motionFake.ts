import { vi } from "vitest";

export type Call = {
  target: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  animation: { cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null; oncancel: (() => void) | null };
};

/** jsdom has no Web Animations API. This one only takes note; nothing ends unless the test says so. */
export function fakeAnimations() {
  const calls: Call[] = [];
  Element.prototype.animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = { cancel: vi.fn(), onfinish: null, oncancel: null };
    calls.push({ target: this, keyframes, options, animation });
    return animation as unknown as Animation;
  } as Element["animate"];
  // The values of styles.css, which jsdom does not load.
  const root = document.documentElement.style;
  root.setProperty("--fast", "150ms");
  root.setProperty("--base", "220ms");
  root.setProperty("--ease-out", "cubic-bezier(0.23, 1, 0.32, 1)");
  root.setProperty("--ease-in-out", "cubic-bezier(0.77, 0, 0.175, 1)");
  return calls;
}

export function removeFakeAnimations() {
  delete (Element.prototype as Partial<Element>).animate;
  document.documentElement.removeAttribute("style");
}

export function preferReducedMotion() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("prefers-reduced-motion: reduce"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** The content of each block of a style sheet opened by this at-rule. */
export function blocksOf(css: string, rule: string) {
  return css.split(rule).slice(1).map((after) => {
    let depth = 0;
    let end = after.indexOf("{");
    do {
      if (after[end] === "{") depth++;
      if (after[end] === "}") depth--;
      end++;
    } while (depth > 0 && end < after.length);
    return after.slice(after.indexOf("{") + 1, end - 1);
  });
}
