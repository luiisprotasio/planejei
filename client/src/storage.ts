import type { Plan } from "../../shared/types.ts";
import { withoutManual } from "./manual.ts";

const PLAN_KEY = "planejei.plan";
const BACKUP_KEY = "planejei.plan.backup";

export type Loaded = { plan: Plan | null; recovered: boolean; backedUp?: boolean };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isNonEmptyString);
}

/** Validates the saved text or an object already read, such as an imported plan. */
export function parsePlan(input: unknown): Plan | null {
  let value = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input);
    } catch {
      return null;
    }
  }

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const has = (key: string) => Object.hasOwn(record, key);

  if (!has("schema") || record.schema !== 1) return null;
  if (!has("course") || !isNonEmptyString(record.course)) return null;
  if (!has("version") || !isNonEmptyString(record.version)) return null;
  if (!has("pathway") || !isNonEmptyString(record.pathway)) return null;
  let entry: Plan["entry"];
  if (has("entry")) {
    if (record.entry !== "computacao") return null;
    entry = "computacao";
  }
  if (
    !has("profiles") ||
    !isNonEmptyStringArray(record.profiles) ||
    record.profiles.length > 2 ||
    new Set(record.profiles).size !== record.profiles.length
  ) {
    return null;
  }
  if (
    !has("currentPeriod") ||
    typeof record.currentPeriod !== "number" ||
    !Number.isSafeInteger(record.currentPeriod) ||
    record.currentPeriod < 1 ||
    record.currentPeriod > 99
  ) {
    return null;
  }
  if (!has("completed") || !isNonEmptyStringArray(record.completed)) return null;
  let past: string[][] | undefined;
  if (has("past")) {
    if (
      !Array.isArray(record.past) ||
      record.past.length !== record.currentPeriod - 1 ||
      !record.past.every(isNonEmptyStringArray)
    ) {
      return null;
    }
    past = record.past.map((period) => [...period]);
  }
  if (
    !has("semesters") ||
    !Array.isArray(record.semesters) ||
    record.semesters.length < 1 ||
    !record.semesters.every(isNonEmptyStringArray)
  ) {
    return null;
  }

  return {
    schema: 1,
    course: record.course,
    version: record.version,
    pathway: record.pathway,
    ...(entry ? { entry } : {}),
    profiles: [...record.profiles],
    currentPeriod: record.currentPeriod,
    completed: [...record.completed],
    ...(past !== undefined ? { past } : {}),
    semesters: record.semesters.map((semester) => [...semester]),
  };
}

export function loadPlan(storage: Storage): Loaded {
  let raw: string | null;
  try {
    raw = storage.getItem(PLAN_KEY);
  } catch {
    return { plan: null, recovered: false, backedUp: false };
  }

  if (raw === null) {
    return { plan: null, recovered: false, backedUp: false };
  }

  const plan = parsePlan(raw);
  if (plan) {
    return { plan, recovered: false, backedUp: false };
  }

  let backedUp = false;
  try {
    storage.setItem(BACKUP_KEY, raw);
    backedUp = true;
    try {
      storage.removeItem(PLAN_KEY);
    } catch {
      // Backup succeeded; ignore cleanup failure.
    }
  } catch {
    // Keep the original entry intact so unreadable data is never lost without a backup.
  }

  return { plan: null, recovered: true, backedUp };
}

export function savePlan(storage: Storage, plan: Plan | null): boolean {
  try {
    if (plan === null) {
      storage.removeItem(PLAN_KEY);
    } else {
      storage.setItem(PLAN_KEY, JSON.stringify(withoutManual(plan)));
    }
    return true;
  } catch {
    return false;
  }
}
