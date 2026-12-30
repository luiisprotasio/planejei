import type { Pathway } from "../../../shared/types.ts";

/** `ghost`: the prerequisite is not on the board, or only another curriculum asks for it. */
export type PathEdge = { from: string; to: string; ghost: boolean };

/** A missing prerequisite and the column where it would fit. `hint`: only another curriculum asks for it. */
export type Ghost = { code: string; column: number; hint: boolean };

function prerequisitesOf(pathway: Pathway, code: string) {
  const entry = Object.hasOwn(pathway.subjects, code) ? pathway.subjects[code] : undefined;
  if (entry?.prerequisites) return { codes: entry.prerequisites, hint: false };
  return { codes: entry?.prerequisitesHint?.prerequisites ?? [], hint: true };
}

/** Everything that has to come before the target, all the way back. A repeated subject counts where it first appears. */
export function prerequisitePath(
  pathway: Pathway,
  columns: string[][],
  target: string,
  current: number,
  completed: ReadonlySet<string>,
): { edges: PathEdge[]; ghosts: Ghost[] } {
  const columnOf = new Map<string, number>();
  columns.forEach((codes, column) => {
    for (const code of codes) if (!columnOf.has(code)) columnOf.set(code, column);
  });
  if (!columnOf.has(target)) return { edges: [], ghosts: [] };

  const edges: (PathEdge & { hint: boolean })[] = [];
  /** Prerequisites before who needs them. */
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (to: string) => {
    seen.add(to);
    const { codes, hint } = prerequisitesOf(pathway, to);
    for (const from of codes) {
      const missing = !columnOf.has(from);
      if (missing && completed.has(from)) continue;
      edges.push({ from, to, ghost: missing || hint, hint });
      if (!seen.has(from)) visit(from);
    }
    order.push(to);
  };
  visit(target);

  // What is still to be taken does not fit in a past period, unless there is no other room.
  const floor = columnOf.get(target)! >= current ? current : 0;
  const earliest = new Map(columnOf);
  const missing = order.filter((code) => !columnOf.has(code));
  for (const code of missing) {
    const before = edges.filter((edge) => edge.to === code).map((edge) => (earliest.get(edge.from) ?? -1) + 1);
    earliest.set(code, Math.max(floor, ...before));
  }

  const placed = new Map(columnOf);
  /** A chain that only another curriculum starts stays that curriculum's, all the way back. */
  const hinted = new Map<string, boolean>();
  const ghosts = missing.reverse().map((code): Ghost => {
    const needed = edges.filter((edge) => edge.from === code);
    const latest = Math.min(...needed.map((edge) => (placed.get(edge.to) ?? columns.length) - 1));
    const regular = pathway.subjects[code]?.period;
    const wanted = Math.max(earliest.get(code)!, regular == null ? latest : regular - 1);
    const column = Math.max(0, Math.min(latest, wanted));
    placed.set(code, column);
    const hint = needed.every((edge) => edge.hint || hinted.get(edge.to) === true);
    hinted.set(code, hint);
    return { code, column, hint };
  });
  return { edges: edges.map(({ from, to, ghost }) => ({ from, to, ghost })), ghosts };
}
