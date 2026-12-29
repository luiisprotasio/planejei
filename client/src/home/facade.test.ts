import { describe, expect, test } from "vitest";
import type { Pathway } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { COLUMN, currentPathway, edgePoints, facadeLayout, relations, STEP } from "./facade.ts";

const layoutOf = (course: string) => facadeLayout(catalog, currentPathway(catalog, course).pathway);
const courses = catalog.courses.map((course) => course.id);

test("has the windows and rows of each course", () => {
  expect(layoutOf("bcc").windows).toHaveLength(27);
  expect(layoutOf("bcc").rows).toBe(5);
  expect(layoutOf("bec").rows).toBe(7);
});

describe.each(courses)("%s", (course) => {
  const { pathway } = currentPathway(catalog, course);
  const { windows, rows, edges } = layoutOf(course);
  const at = new Map(windows.map((window) => [window.code, window]));

  test("shows every required subject from semester 1 to 6, one per place", () => {
    const expected = Object.keys(pathway.subjects).filter((code) => {
      const { period } = pathway.subjects[code]!;
      return period !== null && period <= 6;
    });
    expect(windows.map(({ code }) => code).sort()).toEqual(expected.sort());
    expect(new Set(windows.map(({ column, row }) => `${column}/${row}`)).size).toBe(windows.length);
    for (const { code, column, row } of windows) {
      expect(column).toBe(pathway.subjects[code]!.period! - 1);
      expect(row).toBeLessThan(rows);
    }
  });

  test("every edge links two windows, from left to right", () => {
    expect(edges.length).toBeGreaterThan(0);
    for (const [from, to] of edges) expect(at.get(from)!.column).toBeLessThan(at.get(to)!.column);
  });

  test("no name stays in capital letters", () => {
    expect(windows.map(({ name }) => name).filter((name) => name === name.toUpperCase())).toEqual([]);
  });

  // 96 px is the smallest row in styles.css; 240 px is a name with the text enlarged.
  test.each([96, 240])("no line touches an unrelated window with rows of %i px", (rowHeight) => {
    const GAP = 6;
    const HALF_STROKE = 2.5;
    const touched: string[] = [];
    for (const [from, to] of edges) {
      const points = edgePoints(at.get(from)!, at.get(to)!).map(([x, y]) => [x, y * rowHeight] as const);
      for (let i = 1; i < points.length; i++) {
        const [x1, y1] = points[i - 1]!;
        const [x2, y2] = points[i]!;
        for (let step = 0; step <= 1000; step++) {
          const x = x1 + ((x2 - x1) * step) / 1000;
          const y = y1 + ((y2 - y1) * step) / 1000;
          for (const { code, column, row } of windows) {
            if (code === from || code === to) continue;
            const dx = Math.max(column * STEP - x, 0, x - (column * STEP + COLUMN));
            const dy = Math.max(row * rowHeight + GAP - y, 0, y - ((row + 1) * rowHeight - GAP));
            if (Math.hypot(dx, dy) < HALF_STROKE) touched.push(`${from}-${to} touches ${code}`);
          }
        }
      }
    }
    expect([...new Set(touched)]).toEqual([]);
  });
});

test("writes names from the source without capital letters, keeping numerals", () => {
  const nameOf = (course: string, code: string) =>
    layoutOf(course).windows.find((window) => window.code === code)?.name;
  expect(nameOf("bec", "INU036")).toBe("Arquitetura e Organização de Computadores II");
  expect(nameOf("bcd", "ICE181")).toBe("Aprendizado de Máquina A");
  expect(nameOf("bcd", "ICE146")).toBe("Ética e Ciência de Dados");
  expect(nameOf("bcc", "CAD103")).toBe("Administração TGA");
});

describe("relations", () => {
  const entry = (period: number, prerequisites: string[] | null) => ({ group: "OB", period, prerequisites });
  const pathway: Pathway = {
    id: "1",
    name: "Teste",
    groups: [],
    subjects: {
      DCC203: entry(1, []),
      DCC219: entry(2, ["DCC203", "XYZ999"]),
      DCC221: entry(3, ["DCC219"]),
      DCC222: entry(3, null),
    },
  };
  const layout = facadeLayout(catalog, pathway);

  test("follows the whole path in both directions", () => {
    expect(relations(layout, pathway, "DCC221").before).toEqual(["DCC203", "DCC219", "XYZ999"]);
    expect(relations(layout, pathway, "DCC203").after).toEqual(["DCC219", "DCC221"]);
  });

  test("does not draw a line to a subject that is not in the facade", () => {
    expect(layout.edges).toEqual([
      ["DCC203", "DCC219"],
      ["DCC219", "DCC221"],
    ]);
  });

  test("tells unknown from none", () => {
    expect(relations(layout, pathway, "DCC222")).toMatchObject({ before: [], unknown: true });
    expect(relations(layout, pathway, "DCC203")).toMatchObject({ before: [], unknown: false });
  });
});
