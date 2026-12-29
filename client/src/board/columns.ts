import { isDone, placeSubject, setCompleted, studentAt, takeSubject, withPast } from "../../../shared/plan.ts";
import type { Catalog, Entry, Plan } from "../../../shared/types.ts";

// A column is an index in the past periods followed by the planned semesters.

export function columnCount(plan: Plan) {
  return (plan.past?.length ?? 0) + plan.semesters.length;
}

export function isPast(plan: Plan, column: number) {
  return column < (plan.past?.length ?? 0);
}

export function codesIn(plan: Plan) {
  return new Set([...(plan.past ?? []), ...plan.semesters].flat());
}

export function periodLabel(column: number) {
  return `${column + 1}º período`;
}

/** What counts as done before the column. A past column has no lock, so there is nothing to compare with. */
export function doneBefore(plan: Plan, column: number) {
  return isPast(plan, column) ? null : new Set(studentAt(plan, column - (plan.past?.length ?? 0)).completed);
}

export function missingFor(entry: Entry | undefined, done: Set<string> | null) {
  return done ? (entry?.prerequisites ?? []).filter((code) => !done.has(code)) : [];
}

/**
 * Changes the period of a subject. Between two past periods, or two current or future ones, "Já cursei" stays
 * as it was. From one side to the other, placing decides.
 */
export function moveSubject(catalog: Catalog, plan: Plan, code: string, from: number, to: number): Plan {
  // Nothing changes, not even the order of the column.
  if (from === to) return plan;
  const before = withPast(catalog, plan);
  // Taken first: placing a topic does not take the other one out, since it can repeat.
  const next = placeSubject(catalog, takeSubject(catalog, before, code, from), code, to);
  if (isPast(before, from) !== isPast(before, to)) return next;
  const done = isDone(before, code, from);
  return isDone(next, code, to) === done ? next : setCompleted(catalog, next, code, done);
}
