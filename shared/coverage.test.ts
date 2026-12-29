import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { recommend } from "./recommend.ts";
import type { Catalog, Fit, Profile } from "./types.ts";

const MINIMUM_OPTIONS = 5;

// Cases where the catalog really lacks subjects, keyed as "course version pathway profile[,profile]".
// Never force a classification to empty this list.
const EXCEPTIONS: string[] = [
  // Engenharia de Computação 2025 has only 4 math electives scored >= 7 (MAT034, MAT047, MAT048, DCC199).
  "bec 2025 01-01 math",
  "bec 2025 01-02 math",
];

// Courses with only required subjects (e.g. computing core) have no electives to cover.
const COURSES_WITHOUT_ELECTIVES = new Set(["computacao"]);

type Coverage = { key: string; options: number };

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

const catalog = readJson<Catalog>("../data/catalog.json");
const fit = readJson<Fit>("../data/fit.json");
const profiles = readJson<Profile[]>("../data/profiles.json");

function measureCoverage(selections: string[][]): Coverage[] {
  return catalog.courses
    .filter((course) => !COURSES_WITHOUT_ELECTIVES.has(course.id))
    .flatMap((course) =>
    course.versions
      .filter((version) => version.current)
      .flatMap((version) =>
        version.pathways.flatMap((pathway) =>
          selections.map((selected) => {
            const result = recommend(catalog, fit, profiles, {
              course: course.id,
              version: version.id,
              pathway: pathway.id,
              profiles: selected,
              completed: [],
              planned: [],
            });
            const options = [...result.available, ...result.blocked, ...result.topics].filter(
              (item) => item.level !== "low",
            ).length;
            return { key: `${course.id} ${version.id} ${pathway.id} ${selected.join(",")}`, options };
          }),
        ),
      ),
  );
}

const singles = profiles.map((profile) => [profile.id]);
const pairs = profiles.flatMap((first, index) =>
  profiles.slice(index + 1).map((second) => [first.id, second.id]),
);

function findProblems(coverage: Coverage[], exceptions: string[]): string[] {
  const excepted = new Set(exceptions);
  const measured = new Set(coverage.map((item) => item.key));
  const fromCoverage = coverage.flatMap(({ key, options }) => {
    const enough = options >= MINIMUM_OPTIONS;
    if (enough === excepted.has(key)) {
      return [enough ? `${key}: unnecessary exception` : `${key}: only ${options} options`];
    }
    return [];
  });
  const unknown = exceptions
    .filter((key) => !measured.has(key))
    .map((key) => `${key}: unknown exception`);
  return [...fromCoverage, ...unknown];
}

test("coverage check reports a gap that has no exception", () => {
  const problems = findProblems([{ key: "x 1 01 math", options: 4 }], []);
  assert.deepEqual(problems, ["x 1 01 math: only 4 options"]);
});

test("coverage check accepts a gap listed as an exception", () => {
  assert.deepEqual(findProblems([{ key: "x 1 01 math", options: 4 }], ["x 1 01 math"]), []);
});

test("coverage check rejects an exception that is no longer needed", () => {
  const problems = findProblems([{ key: "x 1 01 math", options: 5 }], ["x 1 01 math"]);
  assert.deepEqual(problems, ["x 1 01 math: unnecessary exception"]);
});

test("coverage check rejects an exception that matches no case", () => {
  assert.deepEqual(findProblems([], ["x 1 01 math"]), ["x 1 01 math: unknown exception"]);
});

test("every profile has options", () => {
  assert.ok(singles.length > 0);
  assert.deepEqual(findProblems(measureCoverage([...singles, ...pairs]), EXCEPTIONS), []);
});

test("computing core has no electives and stays outside elective coverage", () => {
  const core = catalog.courses.find((course) => course.id === "computacao");
  assert.ok(core, "expected computacao course in catalog");
  const currentVersions = core.versions.filter((version) => version.current);
  assert.ok(currentVersions.length > 0);

  for (const version of currentVersions) {
    for (const pathway of version.pathways) {
      const electives = Object.values(pathway.subjects).filter((entry) => entry.period === null);
      assert.deepEqual(electives, []);
      const result = recommend(catalog, fit, profiles, {
        course: core.id,
        version: version.id,
        pathway: pathway.id,
        profiles: [profiles[0].id],
        completed: [],
        planned: [],
      });
      assert.deepEqual(result.available, []);
      assert.deepEqual(result.blocked, []);
    }
  }
});
