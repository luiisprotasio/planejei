/**
 * Temporary local copy of the Finding contract from issue #91.
 * Removed once shared/consistency.ts lands on main.
 */
export type Finding = {
  rule:
    | "max_hours"
    | "min_hours"
    | "max_semesters"
    | "prerequisite"
    | "three_periods"
    | "pending_required"
    | "missing_required"
    | "group_hours"
    | "unknown_subject";
  level: "problem" | "check";
  /** Board column, 0-indexed; null when it applies to the whole plan. */
  column: number | null;
  codes: string[];
  missing?: string[];
  hours?: number;
  limit?: number;
  group?: string;
};
