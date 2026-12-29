import type { Catalog, Pathway } from "../../../shared/types.ts";

export type Window = { code: string; name: string; column: number; row: number };
export type Layout = { windows: Window[]; rows: number; semesters: number[]; width: number; edges: [string, string][] };

const SEMESTERS = [1, 2, 3, 4, 5, 6];

// The gap is the same as in .facade-grid in styles.css. Heights are in rows, because the text decides their size.
const GAP = 32;
const STUB = 8;
/** Of a facade with every semester. A shorter course has fewer columns, with the same size. */
const WIDTH = 1080;
export const STEP = (WIDTH + GAP) / SEMESTERS.length;
export const COLUMN = STEP - GAP;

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

export function facadeLayout(catalog: Catalog, pathway: Pathway): Layout {
  const last = Math.max(...Object.values(pathway.subjects).map(({ period }) => period ?? 0));
  const semesters = SEMESTERS.filter((semester) => semester <= last);
  const columns = semesters.map((semester) =>
    Object.keys(pathway.subjects).filter((code) => pathway.subjects[code]!.period === semester),
  );
  const windows = columns.flatMap((codes, column) =>
    codes.map((code, row) => ({ code, name: nameOf(catalog, code), column, row })),
  );
  const shown = new Set(windows.map(({ code }) => code));
  const edges = windows.flatMap(({ code }) =>
    (pathway.subjects[code]!.prerequisites ?? [])
      .filter((prerequisite) => shown.has(prerequisite))
      .map((prerequisite): [string, string] => [prerequisite, code]),
  );
  return {
    windows,
    rows: Math.max(...columns.map((codes) => codes.length)),
    semesters,
    width: columns.length * STEP - GAP,
    edges,
  };
}

export function nameOf(catalog: Catalog, code: string) {
  // A saved plan can have any text as a code, such as "constructor".
  return Object.hasOwn(catalog.subjects, code) ? readableName(catalog.subjects[code]!.name) : code;
}

/** Everything on the path to a subject and from it. `before` may have codes that are not in the facade. */
export function relations({ windows }: Layout, pathway: Pathway, code: string) {
  const prerequisites = (of: string) => pathway.subjects[of]?.prerequisites ?? [];
  const order = windows.map((window) => window.code);

  const before = reach(code, prerequisites);
  const after = reach(code, (of) => order.filter((other) => prerequisites(other).includes(of)));
  return {
    before: [...order.filter((other) => before.has(other)), ...[...before].filter((other) => !order.includes(other))],
    after: order.filter((other) => after.has(other)),
    unknown: pathway.subjects[code]?.prerequisites === null,
  };
}

function reach(start: string, next: (code: string) => string[]) {
  const seen = new Set<string>();
  const visit = (code: string) => {
    for (const other of next(code)) {
      if (seen.has(other)) continue;
      seen.add(other);
      visit(other);
    }
  };
  visit(start);
  return seen;
}

/**
 * Points in [px, rows]. Between columns a line keeps STUB px away from both; to skip columns it runs
 * between two rows. So it never passes behind a window, whatever the height of the rows.
 */
export function edgePoints(from: Window, to: Window): [number, number][] {
  const start = from.column * STEP + COLUMN;
  const end = to.column * STEP;
  const between = Math.max(from.row, to.row);
  const skip: [number, number][] = [
    [start + GAP - STUB, between],
    [end - GAP + STUB, between],
  ];
  return [
    [start, from.row + 0.5],
    [start + STUB, from.row + 0.5],
    ...(to.column - from.column > 1 ? skip : []),
    [end - STUB, to.row + 0.5],
    [end, to.row + 0.5],
  ];
}
