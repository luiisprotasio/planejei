import { studentAt } from "../../../shared/plan.ts";
import type { Entry, Plan } from "../../../shared/types.ts";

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
