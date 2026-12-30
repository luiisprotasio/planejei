import { describe, expect, test } from "vitest";
import { catalog } from "../data.ts";
import { filterRows, pathwayRows, sectorOf, sectorsOf } from "./search.ts";
import { SECTOR_NAMES, sectorLabel } from "./sectors.ts";

const pathways = catalog.courses.flatMap((course) =>
  course.versions.flatMap((version) =>
    version.pathways.map((pathway) => [`${course.id} ${version.id} ${pathway.id}`, pathway] as const),
  ),
);

test.each([
  ["DCC001", "DCC"],
  ["ICE019", "ICE"],
  ["DCCXXX", "DCC"],
  ["DCC", "Outros"],
  ["001", "Outros"],
  ["dcc001", "Outros"],
  ["D-001", "Outros"],
])("the sector of %s is %s", (code, sector) => {
  expect(sectorOf(code)).toBe(sector);
});

describe("in every course, curriculum and pathway of the site", () => {
  test("there is something to check", () => {
    expect(new Set(catalog.courses.map(({ id }) => id)).size).toBe(6);
  });

  test.each(pathways)("%s: the sectors add up to the subjects, DCC first and then the largest", (_, pathway) => {
    const rows = pathwayRows(catalog, pathway);
    const sectors = sectorsOf(rows);
    expect(sectors.reduce((total, { count }) => total + count, 0)).toBe(Object.keys(pathway.subjects).length);
    for (const { id, count } of sectors) expect(filterRows(rows, "", "all", id)).toHaveLength(count);

    expect(sectors.findIndex(({ id }) => id === "DCC")).toBe(rows.some(({ code }) => sectorOf(code) === "DCC") ? 0 : -1);
    const others = sectors.filter(({ id }) => id !== "DCC").map(({ count }) => count);
    expect(others).toEqual([...others].sort((a, b) => b - a));
  });
});

test("without a sector the filter is the same as before", () => {
  const rows = pathwayRows(catalog, pathways[0]![1]);
  expect(filterRows(rows, "", "all")).toEqual(rows);
  expect(filterRows(rows, "", "all", "")).toEqual(rows);
});

test("names a sector only when an official page does, and ICE is only the institute's own codes", () => {
  expect(SECTOR_NAMES.INU).toBeUndefined();
  expect(SECTOR_NAMES.EEE).toBeUndefined();
  expect(sectorLabel("INU", 3)).toBe("INU (3)");
  expect(sectorLabel("ICE", 2)).toBe("ICE · Instituto de Ciências Exatas (2)");
});
