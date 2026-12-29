import type { Pathway } from "../../../shared/types.ts";

export type Link = { from: string; to: string; late: boolean };

/** A card inside the board content: its sides and the height where arrows touch it. */
export type Box = { left: number; right: number; middle: number };

export type Arrow = { from: string; to: string; late: boolean; on: boolean; d: string };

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
    const group = groups.get(link[end]);
    if (group) group.push(link);
    else groups.set(link[end], [link]);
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

export function arrowPaths(
  links: Link[],
  boxes: ReadonlyMap<string, Box>,
  selected: string | null,
): Arrow[] {
  const drawable = links.filter((link) => boxes.has(link.from) && boxes.has(link.to));
  const leaving = spread(drawable, "from");
  const arriving = spread(drawable, "to");
  return drawable.map((link) => {
    const a = boxes.get(link.from)!;
    const b = boxes.get(link.to)!;
    return {
      ...link,
      on: selected === link.from || selected === link.to,
      d: curve(a, a.middle + leaving.get(link)!, b, b.middle + arriving.get(link)!),
    };
  });
}
