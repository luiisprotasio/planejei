/*
 * For element.animate(), which reads neither the variables of styles.css nor the preference by itself.
 * Whoever moves something with it has to ask reducedMotion() first.
 */

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const variable = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function duration(name: "--fast" | "--base") {
  const value = variable(name);
  // The build may write 150ms as .15s.
  return (parseFloat(value) || 0) * (value.endsWith("ms") ? 1 : 1000);
}

export function animate(
  element: Element,
  keyframes: Keyframe[],
  easing: "--ease-out" | "--ease-in-out",
  options: KeyframeAnimationOptions,
): Animation | undefined {
  // Without the Web Animations API the screen just changes.
  return element.animate?.(keyframes, { ...options, easing: variable(easing) || "ease" });
}
