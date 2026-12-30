import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { generalElectives } from "./general.ts";
import type { Catalog, Fit } from "./types.ts";

const load = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
const catalog = load("catalog.json") as Catalog;
const fit = load("fit.json") as Fit;

const pathwayOf = (course: string, version: string) =>
  catalog.courses.find(({ id }) => id === course)!.versions.find(({ id }) => id === version)!.pathways[0]!;
const codes = (course: string, version: string) =>
  generalElectives(catalog, fit, course, pathwayOf(course, version)).map(({ code }) => code);

test("electives required in more of the other courses come first", () => {
  assert.deepEqual(codes("bsi", "2024").slice(0, 3), ["DCC129", "DCC641", "DCC642"]);
  assert.deepEqual(codes("bmc", "2025").slice(0, 3), ["DCC024", "DCC605", "DCC094"]);
  // The same number of courses: first what appeared in the recent offers.
  assert.equal(codes("bcc", "2024")[0], "DCC194");
});

test("each one names the other courses that require it, never the own course or the core", () => {
  const [first] = generalElectives(catalog, fit, "bsi", pathwayOf("bsi", "2024"));
  assert.deepEqual(first!.courses, ["Ciência da Computação", "Matemática Computacional", "Engenharia de Computação"]);
  for (const { id, name, versions } of catalog.courses) {
    for (const version of versions) {
      for (const { courses } of generalElectives(catalog, fit, id, version.pathways[0]!)) {
        assert.ok(courses.length > 0);
        assert.ok(!courses.includes(name) && !courses.includes("Computação"), `${id} ${version.id}`);
      }
    }
  }
});

test("only electives of the pathway, without topics and activities", () => {
  for (const { id, versions } of catalog.courses) {
    for (const version of versions) {
      for (const pathway of version.pathways) {
        for (const { code } of generalElectives(catalog, fit, id, pathway)) {
          assert.equal(pathway.subjects[code]!.period, null, code);
          assert.equal(catalog.subjects[code]!.isTopic, false, code);
          assert.ok(fit.subjects[code], code);
        }
      }
    }
  }
});

test("leaves out what a required subject of the course already covers", () => {
  // Computer Science requires Equações Diferenciais C; Information Systems does not.
  for (const version of ["2024", "2026"]) {
    assert.ok(!codes("bcc", version).some((code) => code === "MAT015" || code === "MAT016"), version);
  }
  assert.ok(codes("bsi", "2024").includes("MAT015"));
});

test("every course with electives has something general to suggest", () => {
  for (const { id, versions } of catalog.courses) {
    if (id === "computacao") continue;
    for (const version of versions) assert.ok(codes(id, version.id).length >= 5, `${id} ${version.id}`);
  }
});
