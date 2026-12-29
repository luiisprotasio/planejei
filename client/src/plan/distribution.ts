import { semesterHours } from "../../../shared/plan.ts";
import type { Catalog, Pathway, Plan, Version } from "../../../shared/types.ts";

/**
 * The catalog does not say which groups a container adds up, nor how much of a group with a range
 * counts as electives. The rule is clear only when every group asks for exact hours and they add up
 * to the course.
 */
function hasClearHours({ groups }: Pathway, { totalHours }: Version) {
  return (
    groups.every(({ kind, minHours, maxHours }) => kind !== "container" && minHours > 0 && minHours === maxHours) &&
    groups.reduce((sum, { minHours }) => sum + minHours, 0) === totalHours
  );
}

/** "unclear": every required subject is in the plan, but the data cannot confirm the electives. */
export function distribution(catalog: Catalog, plan: Plan): "incomplete" | "unclear" | "distributed" {
  const version = catalog.courses
    .find(({ id }) => id === plan.course)
    ?.versions.find(({ id }) => id === plan.version);
  const pathway = version?.pathways.find(({ id }) => id === plan.pathway);
  if (!version || !pathway) return "unclear";

  // A repeated topic counts once: the catalog does not say how many times it can count.
  const placed = new Set([...plan.completed, ...plan.semesters.flat()]);
  const entries = Object.entries(pathway.subjects);
  if (entries.some(([code, { period }]) => period !== null && !placed.has(code))) return "incomplete";
  if (!hasClearHours(pathway, version)) return "unclear";

  for (const { id, kind, minHours } of pathway.groups) {
    if (kind === "free") continue;
    const codes = entries.filter(([code, { group }]) => group === id && placed.has(code)).map(([code]) => code);
    const { known, unknown } = semesterHours(catalog, codes);
    if (known < minHours) return unknown > 0 ? "unclear" : "incomplete";
  }
  return "distributed";
}
