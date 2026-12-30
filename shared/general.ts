import type { Catalog, Fit, Pathway } from "./types.ts";

export type GeneralElective = { code: string; /** The other courses that require it. */ courses: string[] };

// By the published syllabi, MAT040 has all that is in these two.
const COVERED_BY: Record<string, string> = { MAT015: "MAT040", MAT016: "MAT040" };

/**
 * For who has no area yet: the electives of the pathway that are required in the other courses.
 * First the ones that more courses require, then the most offered and the ones that come earlier.
 */
export function generalElectives(catalog: Catalog, fit: Fit, courseId: string, pathway: Pathway): GeneralElective[] {
  const found = new Map<string, { courses: string[]; period: number }>();
  for (const { id, name, versions } of catalog.courses) {
    // The common core repeats the subjects of its two courses.
    if (id === courseId || id === "computacao") continue;
    const version = versions.find(({ current }) => current) ?? versions[0]!;
    for (const { subjects } of version.pathways) {
      for (const [code, { period }] of Object.entries(subjects)) {
        if (period === null || pathway.subjects[code]?.period !== null) continue;
        if (typeof pathway.subjects[COVERED_BY[code] ?? ""]?.period === "number") continue;
        // Without scores it is an activity or a supervised work.
        if (catalog.subjects[code]!.isTopic || !fit.subjects[code]) continue;
        const item = found.get(code) ?? { courses: [], period };
        if (!item.courses.includes(name)) item.courses.push(name);
        item.period = Math.min(item.period, period);
        found.set(code, item);
      }
    }
  }
  const terms = (code: string) => new Set(catalog.subjects[code]!.offers).size;
  return [...found]
    .sort(
      ([a, x], [b, y]) =>
        y.courses.length - x.courses.length ||
        terms(b) - terms(a) ||
        x.period - y.period ||
        a.localeCompare(b),
    )
    .map(([code, { courses }]) => ({ code, courses }));
}
