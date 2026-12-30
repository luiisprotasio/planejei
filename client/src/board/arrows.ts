import type { Pathway } from "../../../shared/types.ts";

/** `on`: part of the highlighted path. `ghost`: comes from a floating card, or is not confirmed. `leaving`: fading out. */
export type Link = { from: string; to: string; late: boolean; on?: boolean; ghost?: boolean; leaving?: boolean };

/** A card inside the board content: its sides and the height where arrows touch it. */
export type Box = { left: number; right: number; middle: number };

/** With its top and bottom, for the arrows of the map, which go down. */
export type Place = Box & { top: number; bottom: number };

export type Arrow = Link & { d: string };

/** One link for each prerequisite on the board. A repeated subject counts where it first appears. */
export function prerequisiteLinks(pathway: Pathway, columns: string[][]): Link[] {
  const columnOf = new Map<string, number>();
  columns.forEach((codes, column) => {
    for (const code of codes) if (!columnOf.has(code)) columnOf.set(code, column);
  });
  return [...columnOf].flatMap(([to, column]) =>
    (pathway.subjects[to]?.prerequisites ?? []).flatMap((from) => {
      const source = columnOf.get(from);
      return source === undefined ? [] : [{ from, to, late: source >= column }];
    }),
  );
}

/** Height offsets that keep the arrows of one card a little apart, in the order of the links. */
function spread(links: Link[], end: "from" | "to"): Map<Link, number> {
  const groups = new Map<string, Link[]>();
  for (const link of links) {
    // Ghosts come and go, and the others must not move because of them.
    const key = `${link[end]}${link.ghost ? "?" : ""}`;
    const group = groups.get(key);
    if (group) group.push(link);
    else groups.set(key, [link]);
  }
  const offsets = new Map<Link, number>();
  for (const group of groups.values()) {
    const step = Math.min(12, 48 / group.length);
    group.forEach((link, index) => offsets.set(link, (index - (group.length - 1) / 2) * step));
  }
  return offsets;
}

function curve(a: Box, ya: number, b: Box, yb: number): string {
  if (a.right <= b.left) {
    const reach = Math.max(26, (b.left - a.right) / 2);
    return `M${a.right} ${ya}C${a.right + reach} ${ya} ${b.left - reach} ${yb} ${b.left - 3} ${yb}`;
  }
  if (a.left >= b.right) {
    return `M${a.left} ${ya}C${a.left - 40} ${ya} ${b.right + 40} ${yb} ${b.right + 3} ${yb}`;
  }
  // Same column: out and back by the right side.
  return `M${a.right} ${ya}C${a.right + 44} ${ya} ${b.right + 44} ${yb} ${b.right + 3} ${yb}`;
}

export function arrowPaths(links: Link[], boxes: ReadonlyMap<string, Box>): Arrow[] {
  const drawable = links.filter((link) => boxes.has(link.from) && boxes.has(link.to));
  const leaving = spread(drawable, "from");
  const arriving = spread(drawable, "to");
  return drawable.map((link) => {
    const a = boxes.get(link.from)!;
    const b = boxes.get(link.to)!;
    return {
      ...link,
      d: curve(a, a.middle + leaving.get(link)!, b, b.middle + arriving.get(link)!),
    };
  });
}
