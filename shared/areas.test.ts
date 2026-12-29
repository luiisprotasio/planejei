import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Area, Areas, Catalog, Classification } from "./types.ts";

const VALID_AREAS = new Set<Area>([
  "software",
  "data_ai",
  "systems_networks",
  "security",
  "theory",
  "algebra_analysis",
  "statistics",
  "optimization",
  "hardware",
  "graphics_games",
  "hci",
  "management",
  "information_science",
  "physics",
]);

const ACTIVITY_NAME =
  /est[aá]gio|monitoria|inicia[cç][aã]o (cient[ií]fica|[aà] (pesquisa|doc[eê]ncia|extens[aã]o))|participa[cç][aã]o|representa[cç][aã]o em|discuss[oõ]es tem[aá]ticas|atividades de extens[aã]o/i;

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

const catalog = readJson<Catalog>("../data/catalog.json");

function loadAreas(): Areas {
  return readJson<Areas>("../data/areas.json");
}

function electiveCodes(): string[] {
  const codes = new Set<string>();
  for (const course of catalog.courses) {
    for (const version of course.versions) {
      for (const pathway of version.pathways) {
        for (const [code, entry] of Object.entries(pathway.subjects)) {
          if (entry.period === null && !catalog.subjects[code].isTopic) codes.add(code);
        }
      }
    }
  }
  return [...codes].sort();
}

function topicTitles(): string[] {
  const titles = Object.values(catalog.subjects).flatMap((subject) => Object.values(subject.topicTitles ?? {}).flat());
  return [...new Set(titles)].sort();
}

function entries(areas: Areas): [string, Classification | null][] {
  return [...Object.entries(areas.subjects), ...Object.entries(areas.topics)];
}

test("every elective subject has a key and no key is left over", () => {
  assert.deepEqual(Object.keys(loadAreas().subjects).sort(), electiveCodes());
});

test("every topic title has a key and no key is left over", () => {
  assert.deepEqual(Object.keys(loadAreas().topics).sort(), topicTitles());
});

test("classifications use known areas, at most two distinct secondaries and are not reviewed", () => {
  for (const [key, value] of entries(loadAreas())) {
    if (value === null) continue;
    assert.deepEqual(Object.keys(value).sort(), ["primary", "reviewed", "secondary"], key);
    assert.equal(value.reviewed, false, key);
    assert.ok(VALID_AREAS.has(value.primary), `${key}: ${value.primary}`);
    assert.ok(value.secondary.length <= 2, key);
    assert.equal(new Set(value.secondary).size, value.secondary.length, key);
    assert.ok(!value.secondary.includes(value.primary), key);
    for (const area of value.secondary) assert.ok(VALID_AREAS.has(area), `${key}: ${area}`);
  }
});

test("anchor subjects keep their area", () => {
  const { subjects } = loadAreas();
  const anchors: Record<string, Area> = {
    DCC057: "data_ai",
    DCC080: "security",
    DCC199: "theory",
    MAT243: "algebra_analysis",
    DCC035: "optimization",
  };
  for (const [code, area] of Object.entries(anchors)) assert.equal(subjects[code]?.primary, area, code);
  assert.equal(subjects.ICE167, null);
});

test("internships, tutoring and similar activities have no area", () => {
  const areas = loadAreas();
  for (const [code, value] of Object.entries(areas.subjects)) {
    if (ACTIVITY_NAME.test(catalog.subjects[code].name)) assert.equal(value, null, code);
  }
  for (const [title, value] of Object.entries(areas.topics)) {
    if (ACTIVITY_NAME.test(title)) assert.equal(value, null, title);
  }
});
