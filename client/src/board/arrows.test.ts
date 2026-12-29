import { describe, expect, it } from "vitest";
import type { Pathway } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { arrowPaths, prerequisiteLinks, type Box } from "./arrows.ts";

const pathwayOf = (subjects: Record<string, string[] | null>): Pathway => ({
  id: "01",
  name: "Teste",
  groups: [],
  subjects: Object.fromEntries(
    Object.entries(subjects).map(([code, prerequisites]) => [
      code,
      { group: "g", period: null, prerequisites },
    ]),
  ),
});

describe("prerequisiteLinks", () => {
  const regularGrids = catalog.courses.flatMap((course) =>
    course.versions.flatMap((version) =>
      version.pathways.map((pathway) => ({
        name: `${course.id} ${version.id} ${pathway.id}`,
        pathway,
      })),
    ),
  );

  it("covers the six courses", () => {
    expect(new Set(regularGrids.map((grid) => grid.name.split(" ")[0])).size).toBe(6);
  });

  it.each(regularGrids)("links every prerequisite of the regular grid: $name", ({ pathway }) => {
    const entries = Object.entries(pathway.subjects).filter(([, entry]) => entry.period !== null);
    const last = Math.max(...entries.map(([, entry]) => entry.period!));
    const columns = Array.from({ length: last }, (_, index) =>
      entries.filter(([, entry]) => entry.period === index + 1).map(([code]) => code),
    );
    const onBoard = new Set(columns.flat());
    const expected = columns.flat().flatMap((to) =>
      (pathway.subjects[to].prerequisites ?? [])
        .filter((from) => onBoard.has(from))
        .map((from) => `${from}>${to}`),
    );

    const links = prerequisiteLinks(pathway, columns);

    expect(expected.length).toBeGreaterThan(0);
    expect(links.map((link) => `${link.from}>${link.to}`)).toEqual(expected);
    expect(links.filter((link) => link.late)).toEqual([]);
  });

  it("marks a prerequisite in the same column or after it as late", () => {
    const pathway = pathwayOf({ A: [], B: ["A"], C: ["A"], D: ["A"] });
    expect(prerequisiteLinks(pathway, [["B"], ["A", "C"], ["D"]])).toEqual([
      { from: "A", to: "B", late: true },
      { from: "A", to: "C", late: true },
      { from: "A", to: "D", late: false },
    ]);
  });

  it("draws nothing for unknown, absent or out of curriculum prerequisites", () => {
    const pathway = pathwayOf({ A: null, B: ["missing"], C: [] });
    expect(prerequisiteLinks(pathway, [["A", "B"], ["C", "outside"]])).toEqual([]);
  });

  it("uses the first position of a repeated subject, once", () => {
    const pathway = pathwayOf({ topic: [], B: ["topic"] });
    expect(prerequisiteLinks(pathway, [["topic"], ["B"], ["topic", "B"]])).toEqual([
      { from: "topic", to: "B", late: false },
    ]);
  });
});

describe("arrowPaths", () => {
  const box = (left: number, middle: number): Box => ({ left, right: left + 100, middle });
  const link = (from: string, to: string, late = false) => ({ from, to, late });
  const paths = (links: ReturnType<typeof link>[], boxes: Record<string, Box>, selected: string | null = null) =>
    arrowPaths(links, new Map(Object.entries(boxes)), selected);

  it("goes forward from the right side to the left side", () => {
    expect(paths([link("A", "B")], { A: box(0, 50), B: box(160, 90) })[0].d).toBe(
      "M100 50C130 50 130 90 157 90",
    );
  });

  it("keeps a minimum curve when the columns are close", () => {
    expect(paths([link("A", "B")], { A: box(0, 50), B: box(110, 50) })[0].d).toBe(
      "M100 50C126 50 84 50 107 50",
    );
  });

  it("loops by the right side inside the same column", () => {
    expect(paths([link("A", "B", true)], { A: box(0, 50), B: box(0, 150) })[0].d).toBe(
      "M100 50C144 50 144 150 103 150",
    );
  });

  it("goes back from the left side to the right side", () => {
    expect(paths([link("A", "B", true)], { A: box(300, 50), B: box(0, 90) })[0].d).toBe(
      "M300 50C260 50 140 90 103 90",
    );
  });

  it("spreads the arrows that share a card", () => {
    const leaving = paths([link("A", "B"), link("A", "C")], {
      A: box(0, 100),
      B: box(200, 100),
      C: box(200, 200),
    });
    expect(leaving.map((arrow) => arrow.d.split("C")[0])).toEqual(["M100 94", "M100 106"]);

    const sources = ["a", "b", "c", "d", "e", "f"];
    const arriving = paths(
      sources.map((from) => link(from, "Z")),
      { ...Object.fromEntries(sources.map((code) => [code, box(0, 100)])), Z: box(200, 100) },
    );
    expect(arriving.map((arrow) => arrow.d.split(" ").at(-1))).toEqual(
      ["80", "88", "96", "104", "112", "120"],
    );
  });

  it("skips a link without both cards and does not leave room for it", () => {
    const arrows = paths([link("A", "B"), link("A", "gone")], { A: box(0, 100), B: box(200, 100) });
    expect(arrows.map((arrow) => arrow.to)).toEqual(["B"]);
    expect(arrows[0].d.startsWith("M100 100C")).toBe(true);
  });

  it("turns on the arrows of the selected subject", () => {
    const links = [link("A", "B"), link("B", "C"), link("A", "C")];
    const boxes = { A: box(0, 0), B: box(200, 0), C: box(400, 0) };
    expect(paths(links, boxes, "B").map((arrow) => arrow.on)).toEqual([true, true, false]);
    expect(paths(links, boxes).map((arrow) => arrow.on)).toEqual([false, false, false]);
  });
});
