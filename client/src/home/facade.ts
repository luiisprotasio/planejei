import type { Catalog } from "../../../shared/types.ts";
import { isManual } from "../manual.ts";

const LOWERCASE = new Set(["à", "ao", "com", "da", "das", "de", "do", "dos", "e", "em"]);
const NUMERAL = /^[IVX]+$/;

/** Part of the source comes in capital letters. Accents that are missing there stay missing. */
export function readableName(name: string) {
  if (name !== name.toUpperCase()) return name;
  return name.replace(/\p{L}+/gu, (word, start: number) => {
    const lower = word.toLowerCase();
    if (NUMERAL.test(word)) return word;
    if (start > 0 && LOWERCASE.has(lower)) return lower;
    return word[0] + lower.slice(1);
  });
}

export function currentPathway(catalog: Catalog, courseId: string) {
  const course = catalog.courses.find(({ id }) => id === courseId) ?? catalog.courses[0]!;
  const version = course.versions.find(({ current }) => current) ?? course.versions[0]!;
  return { course, version, pathway: version.pathways[0]! };
}

export function nameOf(catalog: Catalog, code: string) {
  // What the person typed stays as typed: "TCC" is not "Tcc".
  if (isManual(code) && Object.hasOwn(catalog.subjects, code)) return catalog.subjects[code]!.name;
  // A saved plan can have any text as a code, such as "constructor".
  return Object.hasOwn(catalog.subjects, code) ? readableName(catalog.subjects[code]!.name) : code;
}
