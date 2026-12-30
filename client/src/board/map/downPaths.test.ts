import { describe, expect, test } from "vitest";
import type { Link, Place } from "../arrows.ts";
import { downPaths } from "./downPaths.ts";

const place = (left: number, top: number): Place => ({
  left,
  right: left + 40,
  top,
  bottom: top + 48,
  middle: top + 24,
});
const link = (from: string, to: string): Link => ({ from, to, late: false });
const boxes = new Map([
  ["A", place(0, 0)],
  ["B", place(50, 0)],
  ["C", place(100, 70)],
]);
const ends = (d: string) => {
  const numbers = d.match(/-?[\d.]+/g)!.map(Number);
  return [numbers.slice(0, 2), numbers.slice(-2)];
};

describe("downPaths", () => {
  test("goes from the bottom of one to the top of the other", () => {
    expect(ends(downPaths([link("A", "C")], boxes)[0]!.d)).toEqual([[20, 48], [120, 66]]);
  });
  test("goes up when the prerequisite is below, and around by below on the same line", () => {
    expect(ends(downPaths([link("C", "A")], boxes)[0]!.d)).toEqual([[120, 70], [20, 52]]);
    expect(ends(downPaths([link("A", "B")], boxes)[0]!.d)).toEqual([[20, 48], [70, 52]]);
  });
  test("leaves out what is not on the map", () => {
    expect(downPaths([link("A", "X")], boxes)).toEqual([]);
  });
});
