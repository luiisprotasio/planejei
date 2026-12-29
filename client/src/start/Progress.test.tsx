import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { blocksOf } from "../subjects/motionFake.ts";
import { Progress } from "./Progress.tsx";

type Point = [number, number];

/** Where the drawn line ends, measured on the path itself. */
function endOfLine(points: Point[], share: number): Point {
  const lengths = points.slice(1).map(([x, y], index) => Math.hypot(x - points[index]![0], y - points[index]![1]));
  let left = share * lengths.reduce((sum, length) => sum + length, 0);
  for (const [index, length] of lengths.entries()) {
    const [from, to] = [points[index]!, points[index + 1]!];
    if (left <= length) return [0, 1].map((axis) => from[axis]! + ((to[axis]! - from[axis]!) * left) / length) as Point;
    left -= length;
  }
  return points.at(-1)!;
}

test.each([1, 2, 3] as const)("in step %i the line ends in the center of its node", (step) => {
  const { container } = render(<Progress step={step} />);
  const line = container.querySelector<SVGPathElement>(".start-progress-done")!;
  const numbers = line.getAttribute("d")!.match(/[\d.]+/g)!.map(Number);
  const points = numbers.flatMap((x, index) => (index % 2 === 0 ? [[x, numbers[index + 1]!] as Point] : []));
  const nodes = [...container.querySelectorAll("circle")];
  const [x, y] = endOfLine(points, 1 - Number(line.style.strokeDashoffset));

  expect(x).toBeCloseTo(Number(nodes[step - 1]!.getAttribute("cx")), 3);
  expect(y).toBeCloseTo(Number(nodes[step - 1]!.getAttribute("cy")), 3);
  expect(nodes.filter((node) => node.hasAttribute("data-on"))).toHaveLength(step);
  expect(screen.getByRole("img", { name: `Passo ${step} de 3` })).toBeTruthy();
});

test("only without reduced motion the graph changes little by little, and the node waits for the line", () => {
  const css = readFileSync(join(import.meta.dirname, "start.css"), "utf8");
  const blocks = blocksOf(css, "@media (prefers-reduced-motion: no-preference)");
  const moving = blocks.join();
  expect(moving).toMatch(/\.start-progress-done \{[^}]*stroke-dashoffset var\(--screen\)/);
  expect(moving).toMatch(/\.start-progress circle\[data-on\] \{[^}]*transition-delay: calc\(var\(--screen\)/);
  const still = blocks.reduce((rest, block) => rest.replace(block, ""), css);
  expect(still).not.toMatch(/\.start-progress[^{}]*\{[^}]*transition/);
});
