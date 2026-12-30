import type { Catalog, Plan } from "../../shared/types.ts";

const MANUAL = /^Manual \d+$/;

export const isManual = (code: string) => MANUAL.test(code);

/**
 * A subject typed by the person joins the catalog in memory, so every screen knows its name and hours.
 * It lives until the page closes, by choice: `withoutManual` keeps it out of what is saved.
 */
export function addManual(catalog: Catalog, name: string, hours: number | null): string {
  let number = 1;
  while (Object.hasOwn(catalog.subjects, `Manual ${number}`)) number++;
  const code = `Manual ${number}`;
  catalog.subjects[code] = { code, name, hours, hoursSource: null, syllabus: null, isTopic: false, offers: [] };
  return code;
}

export function hasManual({ completed, past = [], semesters }: Plan): boolean {
  return [completed, ...past, ...semesters].some((codes) => codes.some(isManual));
}

export function withoutManual(plan: Plan): Plan {
  const keep = (codes: string[]) => codes.filter((code) => !isManual(code));
  return {
    ...plan,
    completed: keep(plan.completed),
    ...(plan.past && { past: plan.past.map(keep) }),
    semesters: plan.semesters.map(keep),
  };
}
