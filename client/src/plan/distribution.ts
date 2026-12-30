import { groupHours, hasClearHours } from "../../../shared/consistency.ts";
import type { Catalog, Plan } from "../../../shared/types.ts";

/** "unclear": every required subject is in the plan, but the data cannot confirm the electives. */
export function distribution(catalog: Catalog, plan: Plan): "incomplete" | "unclear" | "distributed" {
  const version = catalog.courses
    .find(({ id }) => id === plan.course)
    ?.versions.find(({ id }) => id === plan.version);
  const pathway = version?.pathways.find(({ id }) => id === plan.pathway);
  if (!version || !pathway) return "unclear";

  // A repeated topic counts once: the catalog does not say how many times it can count.
  const placed = new Set([...plan.completed, ...plan.semesters.flat()]);
  if (Object.entries(pathway.subjects).some(([code, { period }]) => period !== null && !placed.has(code))) {
    return "incomplete";
  }
  if (!hasClearHours(pathway, version)) return "unclear";
  for (const { group, known, unknown } of groupHours(catalog, pathway, placed)) {
    if (group.kind !== "free" && known < group.minHours) return unknown > 0 ? "unclear" : "incomplete";
  }
  return "distributed";
}
