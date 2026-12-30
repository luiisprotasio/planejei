import { describe, expect, test } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Plan } from "../../../shared/types.ts";
import { catalog } from "../data.ts";
import { distribution } from "./distribution.ts";

const base = createPlan(catalog, { course: "bsi", version: "2019", pathway: "01-01", profiles: [], currentPeriod: 1 });
const version = catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2019")!;
const entries = Object.entries(version.pathways[0]!.subjects);
const required = entries.filter(([, { period }]) => period !== null).map(([code]) => code);
const electives = entries.filter(([, { period }]) => period === null).map(([code]) => code);

/** Electives, one by one, until they reach the hours. */
function electivesUpTo(hours: number) {
  let sum = 0;
  return electives.filter((code) => {
    if (sum >= hours) return false;
    sum += catalog.subjects[code]!.hours!;
    return true;
  });
}

const full: Plan = { ...base, completed: required, semesters: [electivesUpTo(780)] };

describe("Sistemas 2019, where the hours of the groups add up to the whole course", () => {
  test("is distributed with every required subject and the hours of electives", () => {
    expect(distribution(catalog, full)).toBe("distributed");
  });

  test("is incomplete without one required subject", () => {
    expect(distribution(catalog, { ...full, completed: required.slice(1) })).toBe("incomplete");
  });

  test("is incomplete with fewer hours of electives", () => {
    expect(distribution(catalog, { ...full, semesters: [electivesUpTo(700)] })).toBe("incomplete");
  });

  test("a repeated subject counts once", () => {
    const topics = Array.from({ length: 13 }, () => "DCC049");
    expect(distribution(catalog, { ...full, semesters: [topics] })).toBe("incomplete");
  });

  test("subjects out of the pathway or of the catalog do not count", () => {
    expect(distribution(catalog, { ...full, semesters: [["DCC203", "GONE01"]] })).toBe("incomplete");
  });

  test("cannot tell when the missing hours may be in a subject with unknown hours", () => {
    const copy = structuredClone(catalog);
    copy.subjects[full.semesters[0]![0]!]!.hours = null;
    expect(distribution(copy, full)).toBe("unclear");
  });
});

test("only says that it is distributed in pathways whose group hours add up to the total", () => {
  const results = catalog.courses.flatMap((course) =>
    course.versions.flatMap((version) =>
      version.pathways.map((pathway) => {
        const plan = { ...base, course: course.id, version: version.id, pathway: pathway.id };
        const all = distribution(catalog, { ...plan, completed: Object.keys(pathway.subjects) });
        return [`${course.id}/${version.id}/${pathway.id}`, all];
      }),
    ),
  );
  expect(results.filter(([, result]) => result === "distributed")).toEqual([
    ["bsi/2019/01-01", "distributed"],
    ["computacao/2024/01", "distributed"],
    ["computacao/2026/01", "distributed"],
  ]);
  expect(results.filter(([, result]) => result === "incomplete")).toEqual([]);
});
