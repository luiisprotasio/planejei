import type { Arrow, Link, Place } from "../arrows.ts";

/** The head goes 3 px past the end of the line, and must stop before the card. */
const SHORT = 4;
const center = ({ left, right }: Place) => (left + right) / 2;

function curve(a: Place, b: Place) {
  const from = center(a);
  const to = center(b);
  if (a.bottom <= b.top) {
    const reach = Math.max(8, (b.top - a.bottom) / 2);
    return `M${from} ${a.bottom}C${from} ${a.bottom + reach} ${to} ${b.top - reach} ${to} ${b.top - SHORT}`;
  }
  if (a.top >= b.bottom) {
    const reach = Math.max(8, (a.top - b.bottom) / 2);
    return `M${from} ${a.top}C${from} ${a.top - reach} ${to} ${b.bottom + reach} ${to} ${b.bottom + SHORT}`;
  }
  // Same line: out and back from below.
  return `M${from} ${a.bottom}C${from} ${a.bottom + 18} ${to} ${b.bottom + 18} ${to} ${b.bottom + SHORT}`;
}

/** Arrows for periods one below the other. */
export function downPaths(links: Link[], boxes: ReadonlyMap<string, Place>): Arrow[] {
  return links.flatMap((link) => {
    const a = boxes.get(link.from);
    const b = boxes.get(link.to);
    return a && b ? [{ ...link, d: curve(a, b) }] : [];
  });
}
