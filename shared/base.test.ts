import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { BaseSubjects, Catalog } from "./types.ts";

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

const catalog = readJson<Catalog>("../data/catalog.json");
const base = readJson<BaseSubjects>("../data/base.json");

test("base.json has valid course ids and no duplicate codes per course", () => {
  const courseIds = new Set(catalog.courses.map((course) => course.id));
  assert.equal(new Set(base.all).size, base.all.length, "duplicate code in base.all");

  for (const [courseId, codes] of Object.entries(base.courses)) {
    assert.ok(courseIds.has(courseId), `unknown course in base.courses: ${courseId}`);
    assert.equal(new Set(codes).size, codes.length, `duplicate code in base.courses.${courseId}`);
    for (const code of codes) {
      assert.ok(!base.all.includes(code), `${courseId} repeats ${code} from base.all`);
    }
  }
});

test("every base code is required in period 1 to 3 across all pathways of current versions", () => {
  for (const course of catalog.courses) {
    const expected = [...base.all, ...(base.courses[course.id] ?? [])];
    const currentVersions = course.versions.filter((version) => version.current);
    assert.ok(currentVersions.length > 0, `no current version for ${course.id}`);

    for (const version of currentVersions) {
      for (const pathway of version.pathways) {
        for (const code of expected) {
          assert.ok(
            Object.hasOwn(catalog.subjects, code),
            `${code} not found in catalog.subjects`,
          );
          const entry = pathway.subjects[code];
          assert.ok(
            entry !== undefined,
            `${code} missing in ${course.id} ${version.id} pathway ${pathway.id}`,
          );
          assert.ok(
            entry.period !== null && entry.period >= 1 && entry.period <= 3,
            `${code} in ${course.id} ${version.id} pathway ${pathway.id} has period ${entry.period} (expected 1..3)`,
          );
        }
      }
    }
  }
});
