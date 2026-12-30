import type { Plan, Version } from "../../../shared/types.ts";

export function periodName(plan: Plan, semester: number) {
  return `${plan.currentPeriod + semester}º período`;
}

export function count(amount: number, one: string, many: string) {
  return `${amount} ${amount === 1 ? one : many}`;
}

export function hoursText({ known, unknown }: { known: number; unknown: number }) {
  if (unknown === 0) return `${known} h`;
  return `${known} h, mais ${count(unknown, "matéria", "matérias")} sem carga conhecida`;
}

/** The versions for a list, the newest first. */
export function versionOptions(versions: Version[]) {
  return versions
    .map(({ id, current, startUnknown }) => ({
      id,
      label: `${id}${current ? " (atual)" : startUnknown ? " (novo)" : ""}`,
    }))
    .sort((a, b) => b.id.localeCompare(a.id));
}
