import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Catalog, Profile } from "./types.ts";

type Fit = { scores: Record<string, number>; reviewed: boolean };
type FitFile = { subjects: Record<string, Fit | null>; topics: Record<string, Fit | null> };

// Credit records and activities: they have no subject of their own, so they get no score.
const ACTIVITY_NAME =
  /est[aá]gio|monitoria|inicia[cç][aã]o (cient[ií]fica|[aà] (pesquisa|doc[eê]ncia|extens[aã]o))|participa[cç][aã]o|representa[cç][aã]o em|discuss[oõ]es tem[aá]ticas|atividades (de extens[aã]o|pr[aá]ticas)|publica[cç][aã]o|organiza[cç][aã]o de evento|cursos? (complementar|de capacita)|experi[eê]ncia t[eé]cnica|viv[eê]ncia profissional|divulga[cç][aã]o d[eo]|forma[cç][aã]o avan[cç]ada|mobilidade acad[eê]mica/i;

// "Empreendedorismo" (ICE028) is credit for running a company, not a class.
const ACTIVITY_CODES = new Set(["ICE028"]);

// Supervised work whose subject each student picks.
const SUPERVISED_WORK_NAME = /^monografia|^projeto orientado em computa|^projeto final de curso/i;

// Pairs of codes for the same subject: they cannot drift apart.
const EQUIVALENT_SUBJECTS = [
  ["DCC011", "DCC222"],
  ["DCC204", "DCC219"],
  ["DCC205", "DCC221"],
  ["DCC603", "DCC094"],
  ["EST241", "EST032"],
  ["INU038", "DCC035"],
  ["INU041", "DCC023"],
];

// Course and area pairs where the catalog has fewer than five electives scored 7 or more.
const COVERAGE_EXCEPTIONS = new Set<string>([
  "bcc:hardware", // only DCC007, DCC041 and DCC042
  "bsi:hardware", // only DCC007, DCC041 and DCC042
  "bcd:software", // only DCC085, DCC089, DCC092 and DCC193
  "bec:math", // only MAT034, MAT047, MAT048 and DCC199
  "bmc:product", // only DCC055, DCC072, DCC193 and DCC194
]);

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

const catalog = readJson<Catalog>("../data/catalog.json");
const areaIds = readJson<Profile[]>("../data/profiles.json").map((profile) => profile.id);

function loadFit(): FitFile {
  return readJson<FitFile>("../data/fit.json");
}

function electiveCodes(courseId?: string): string[] {
  const codes = new Set<string>();
  for (const course of catalog.courses) {
    for (const version of course.versions) {
      if (courseId !== undefined && (course.id !== courseId || !version.current)) continue;
      for (const pathway of version.pathways) {
        for (const [code, entry] of Object.entries(pathway.subjects)) {
          if (entry.period === null && !catalog.subjects[code].isTopic) codes.add(code);
        }
      }
    }
  }
  return [...codes].sort();
}

function currentTopicTitles(): string[] {
  const titles = Object.values(catalog.subjects).flatMap((subject) => {
    const latest = [...subject.offers].sort().at(-1);
    return latest === undefined ? [] : (subject.topicTitles?.[latest] ?? []);
  });
  return [...new Set(titles)].sort();
}

function score(fit: FitFile, code: string, area: string): number {
  return fit.subjects[code]?.scores[area] ?? 0;
}

test("the file has only subjects and topics at the top", () => {
  assert.deepEqual(Object.keys(loadFit()).sort(), ["subjects", "topics"]);
});

test("every catalog subject has a key and no key is left over", () => {
  const scored = Object.keys(loadFit().subjects);
  const known = new Set(Object.keys(catalog.subjects));
  assert.deepEqual([...known].filter((code) => !scored.includes(code)).sort(), [], "missing from fit.json");
  assert.deepEqual(scored.filter((code) => !known.has(code)).sort(), [], "not in the catalog");
});

test("only the topics of the latest offered term have a key", () => {
  assert.deepEqual(Object.keys(loadFit().topics).sort(), currentTopicTitles());
});

test("scores use known areas, integers from 1 to 10 and are not reviewed", () => {
  const fit = loadFit();
  for (const [key, value] of [...Object.entries(fit.subjects), ...Object.entries(fit.topics)]) {
    if (value === null) continue;
    assert.deepEqual(Object.keys(value).sort(), ["reviewed", "scores"], key);
    assert.equal(value.reviewed, false, key);
    for (const [area, points] of Object.entries(value.scores)) {
      assert.ok(areaIds.includes(area), `${key}: ${area}`);
      assert.ok(Number.isInteger(points) && points >= 1 && points <= 10, `${key}: ${area} = ${points}`);
    }
  }
});

// A subject of topics has no score of its own either: its themes are scored.
test("activities, supervised work and topic subjects are null and everything else has scores", () => {
  const fit = loadFit();
  for (const [code, value] of Object.entries(fit.subjects)) {
    const { name, isTopic } = catalog.subjects[code];
    const hasNoSubject =
      isTopic || ACTIVITY_CODES.has(code) || ACTIVITY_NAME.test(name) || SUPERVISED_WORK_NAME.test(name);
    assert.equal(value === null, hasNoSubject, `${code} ${name}`);
  }
  for (const [title, value] of Object.entries(fit.topics)) {
    assert.equal(value === null, ACTIVITY_NAME.test(title), title);
  }
});

test("equivalent subjects have the same scores", () => {
  const { subjects } = loadFit();
  for (const [code, twin] of EQUIVALENT_SUBJECTS) {
    assert.ok(subjects[code], code);
    assert.deepEqual(subjects[code], subjects[twin], `${code} and ${twin}`);
  }
});

test("anchor subjects keep a high score in their area", () => {
  const fit = loadFit();
  const anchors: Record<string, Record<string, number>> = {
    "data-ai": { DCC057: 10, DCC028: 10 },
    software: { DCC072: 10, DCC089: 10, DCC085: 10 },
    systems: { DCC605: 10, DCC023: 10, DCC080: 10 },
    theory: { DCC129: 10, DCC207: 10, DCC199: 9 },
    math: { MAT243: 10, MAT048: 10, MAT232: 10 },
    product: { DCC055: 10, DCC083: 9, DCC193: 9 },
    hardware: { DCC007: 10, ELT137: 10, DCC006: 10 },
  };
  assert.deepEqual(Object.keys(anchors).sort(), [...areaIds].sort());
  for (const [area, subjects] of Object.entries(anchors)) {
    for (const [code, minimum] of Object.entries(subjects)) {
      assert.ok(score(fit, code, area) >= minimum, `${code} in ${area}: ${score(fit, code, area)} < ${minimum}`);
    }
  }
});

test("no theme of Tópicos em Informática II ties with data mining or AI in data-ai", () => {
  const fit = loadFit();
  const subject = catalog.subjects.DCC069;
  const latest = [...subject.offers].sort().at(-1) as string;
  for (const title of subject.topicTitles?.[latest] ?? []) {
    assert.ok((fit.topics[title]?.scores["data-ai"] ?? 0) < score(fit, "DCC057", "data-ai"), title);
  }
});

test("every area has five electives scored 7 or more in each current course", () => {
  const fit = loadFit();
  const short: string[] = [];
  for (const course of catalog.courses) {
    const codes = electiveCodes(course.id);
    if (codes.length === 0) continue;
    for (const area of areaIds) {
      if (codes.filter((code) => score(fit, code, area) >= 7).length < 5) short.push(`${course.id}:${area}`);
    }
  }
  assert.deepEqual(short.sort(), [...COVERAGE_EXCEPTIONS].sort());
});
