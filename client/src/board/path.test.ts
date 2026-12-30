import { describe, expect, it } from "vitest";
import type { Pathway } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { prerequisitePath } from "./path.ts";

type Entry = Pathway["subjects"][string];
const pathwayOf = (subjects: Record<string, [period: number | null, prerequisites: string[] | null, hint?: string[]]>) =>
  ({
    id: "01",
    name: "Teste",
    groups: [],
    subjects: Object.fromEntries(
      Object.entries(subjects).map(([code, [period, prerequisites, hint]]): [string, Entry] => [
        code,
        {
          group: "g",
          period,
          prerequisites,
          ...(hint && { prerequisitesHint: { prerequisites: hint, source: "bcc-2019" } }),
        },
      ]),
    ),
  }) as Pathway;

const calculus = pathwayOf({ c1: [1, []], c2: [2, ["c1"]], c3: [3, ["c2"]], other: [1, []] });
const at = (pathway: Pathway, columns: string[][], target: string, current = 0, completed: string[] = []) => {
  const { edges, ghosts } = prerequisitePath(pathway, columns, target, current, new Set(completed));
  return {
    edges: edges.map(({ from, to, ghost }) => `${from}>${to}${ghost ? "?" : ""}`).sort(),
    ghosts: Object.fromEntries(ghosts.map(({ code, column }) => [code, column])),
  };
};

describe("prerequisitePath", () => {
  it("goes all the way back, and only back", () => {
    expect(at(calculus, [["c1", "other"], ["c2"], ["c3"]], "c3")).toEqual({ edges: ["c1>c2", "c2>c3"], ghosts: {} });
    expect(at(calculus, [["c1", "other"], ["c2"], ["c3"]], "c1")).toEqual({ edges: [], ghosts: {} });
  });

  it("brings every missing prerequisite, in periods before", () => {
    const both = ["c1>c2?", "c2>c3?"];
    expect(at(calculus, [[], [], [], [], ["c3"]], "c3")).toEqual({ edges: both, ghosts: { c1: 0, c2: 1 } });
    // Tighter than the regular grid, still in order.
    expect(at(calculus, [[], [], ["c3"]], "c3").ghosts).toEqual({ c1: 0, c2: 1 });
  });

  it("prefers periods that can still be taken", () => {
    expect(at(calculus, [[], [], [], [], [], ["c3"]], "c3", 3).ghosts).toEqual({ c1: 3, c2: 4 });
    // With no room for both, order comes first.
    expect(at(calculus, [[], [], [], [], ["c3"]], "c3", 3).ghosts).toEqual({ c1: 2, c2: 3 });
  });

  it("stays on the board when there is no period before", () => {
    expect(at(calculus, [["c3"]], "c3").ghosts).toEqual({ c1: 0, c2: 0 });
  });

  it("finds what is missing behind a subject that is on the board", () => {
    expect(at(calculus, [[], ["c2"], ["c3"]], "c3")).toEqual({ edges: ["c1>c2?", "c2>c3"], ghosts: { c1: 0 } });
  });

  it("does not ask again for what was already taken", () => {
    expect(at(calculus, [[], [], ["c3"]], "c3", 0, ["c2"])).toEqual({ edges: [], ghosts: {} });
  });

  it("brings a shared prerequisite once, before all that need it", () => {
    const diamond = pathwayOf({ a: [3, []], b: [null, ["a"]], c: [null, ["a"]], d: [null, ["b", "c"]] });
    expect(at(diamond, [[], ["b"], [], ["d"]], "d").ghosts).toEqual({ a: 0, c: 2 });
  });

  it("uses another curriculum when the current one publishes nothing, and says so", () => {
    const pathway = pathwayOf({ c2: [2, []], c3: [null, null, ["c2"]], x: [null, null] });
    const path = prerequisitePath(pathway, [[], [], ["c3"]], "c3", 0, new Set());
    expect(path.ghosts).toEqual([{ code: "c2", column: 1, hint: true }]);
    // On the board too: the current curriculum does not confirm that arrow.
    expect(at(pathway, [["c2"], ["c3"]], "c3")).toEqual({ edges: ["c2>c3?"], ghosts: {} });
    expect(at(pathway, [["x"]], "x")).toEqual({ edges: [], ghosts: {} });
  });

  it("says so all the way back a chain that only another curriculum starts", () => {
    const pathway = pathwayOf({ t: [null, null, ["a", "own"]], a: [null, ["b"]], b: [null, ["c"]], c: [null, []], own: [null, ["b"]] });
    const hints = (column: string[]) =>
      Object.fromEntries(prerequisitePath(pathway, [column], "t", 0, new Set()).ghosts.map(({ code, hint }) => [code, hint]));
    expect(hints(["t"])).toEqual({ own: true, a: true, b: true, c: true });
    // A subject of the plan asks for b in the current curriculum: it is missing, and so is what it needs.
    expect(hints(["t", "own"])).toEqual({ a: true, b: false, c: false });
  });

  it("survives a cycle and a subject that is not on the board", () => {
    const cycle = pathwayOf({ a: [null, ["b"]], b: [null, ["a"]] });
    expect(at(cycle, [[], ["a"]], "a").ghosts).toEqual({ b: 0 });
    expect(at(calculus, [[]], "c3")).toEqual({ edges: [], ghosts: {} });
  });

  it("keeps the order for every subject of the real curricula", () => {
    for (const course of catalog.courses)
      for (const version of course.versions)
        for (const pathway of version.pathways)
          for (const code of Object.keys(pathway.subjects)) {
            const columns: string[][] = Array.from({ length: 12 }, () => []);
            columns[11] = [code];
            const { edges, ghosts } = prerequisitePath(pathway, columns, code, 0, new Set());
            const column = new Map([[code, 11], ...ghosts.map((ghost) => [ghost.code, ghost.column] as const)]);
            for (const { from, to } of edges) expect(column.get(from)).toBeLessThan(column.get(to)!);
          }
  });
});
