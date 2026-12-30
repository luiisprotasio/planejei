import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { checkConsistency, type Finding } from "./consistency.ts";
import { regularPast, startPlan } from "./plan.ts";
import type { Catalog, Entry, Group, Plan, Version } from "./types.ts";

const real: Catalog = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"));

const HOURS: Record<string, number | null> = {
  H15: 15, H45: 45, H60: 60, H180: 180, H195: 195, H210: 210, H420: 420, H480: 480, H495: 495, UNK: null,
};

type Spec = [period: number | null, prerequisites?: string[] | null, group?: string];

/** A catalog with one course and one pathway. Hours come from the code (`H60…` = 60 h). */
function fixture(
  subjects: Record<string, Spec>,
  version: Partial<Version> = {},
  groups: Group[] = [],
): Catalog {
  const entries: Record<string, Entry> = {};
  const list: Catalog["subjects"] = {};
  for (const [code, [period, prerequisites = [], group = "OB"]] of Object.entries(subjects)) {
    entries[code] = { group, period, prerequisites };
    const hours = code.split("_")[0] in HOURS ? HOURS[code.split("_")[0]] : 60;
    list[code] = { code, name: code, hours, offers: [], isTopic: false } as unknown as Catalog["subjects"][string];
  }
  return {
    sources: {},
    offerTerms: [],
    courses: [{
      id: "c",
      name: "C",
      versions: [{
        id: "v",
        current: true,
        totalHours: 0,
        minSemesters: null,
        maxSemesters: 17,
        minSemesterHours: 210,
        maxSemesterHours: 480,
        sources: [],
        pathways: [{ id: "p", name: "P", groups, subjects: entries }],
        ...version,
      }],
    }],
    subjects: list,
  };
}

function plan(semesters: string[][], overrides: Partial<Plan> = {}): Plan {
  return {
    schema: 1, course: "c", version: "v", pathway: "p", profiles: [],
    currentPeriod: 1, completed: [], past: [], semesters, ...overrides,
  };
}

const of = (rule: Finding["rule"], findings: Finding[]) => findings.filter((f) => f.rule === rule);
/** Free subjects with no grade period, to fill hours without triggering other rules. */
const free = (...codes: string[]): Record<string, Spec> =>
  Object.fromEntries(codes.map((code) => [code, [null] as Spec]));

test("max_hours: the limit is allowed, one subject above it is a problem", () => {
  const catalog = fixture(free("H480", "H15"));
  assert.deepEqual(of("max_hours", checkConsistency(catalog, plan([["H480"]]))), []);
  assert.deepEqual(of("max_hours", checkConsistency(catalog, plan([["H480", "H15"]]))), [
    { rule: "max_hours", level: "problem", column: 0, codes: ["H480", "H15"], hours: 495, limit: 480 },
  ]);
});

test("max_hours: unknown hours ask to check, unless the known ones already exceed", () => {
  const catalog = fixture(free("H420", "H495", "UNK"));
  assert.deepEqual(of("max_hours", checkConsistency(catalog, plan([["H420", "UNK"]]))), [
    { rule: "max_hours", level: "check", column: 0, codes: ["UNK"], hours: 420, limit: 480 },
  ]);
  assert.equal(of("max_hours", checkConsistency(catalog, plan([["H495", "UNK"]])))[0].level, "problem");
});

test("max_hours: the internship semester goes up to the internship limit", () => {
  const groups: Group[] = [{ id: "4", name: "Estágio Obrigatório", minHours: 180, maxHours: 180, kind: "list" }];
  const catalog = fixture(
    { H180: [null, [], "4"], H210: [null], H420: [null], H480: [null] },
    { maxSemesterHours: 450, internshipSemesterHours: 480 },
    groups,
  );
  const max = (codes: string[]) => of("max_hours", checkConsistency(catalog, plan([codes])));
  assert.equal(max(["H480"])[0].limit, 450);
  assert.deepEqual(max(["H180", "H210"]), []);
  assert.equal(max(["H180", "H420"])[0].limit, 480);
});

test("max_hours: groups outside the limits are not counted", () => {
  const catalog = fixture({ H480: [null], H45: [null, [], "9"] }, { hoursExemptGroups: ["9"] });
  assert.deepEqual(of("max_hours", checkConsistency(catalog, plan([["H480", "H45"]]))), []);
});

test("max_hours: subjects already done are not part of the load", () => {
  const groups: Group[] = [{ id: "4", name: "Estágio Obrigatório", minHours: 180, maxHours: 180, kind: "list" }];
  const catalog = fixture(
    { H480: [null], H60: [null], H15: [null], UNK: [null], H180: [null, [], "4"] },
    { maxSemesterHours: 450, internshipSemesterHours: 480 },
    groups,
  );
  const max = (codes: string[], completed: string[]) =>
    of("max_hours", checkConsistency(catalog, plan([codes], { completed })));
  // Neither its hours nor its unknown hours count
  assert.deepEqual(max(["H60", "UNK"], ["H60", "UNK"]), []);
  // A done internship does not raise the limit, and only what is left is reported
  assert.deepEqual(max(["H480", "H60", "H180"], ["H60", "H180"]), [
    { rule: "max_hours", level: "problem", column: 0, codes: ["H480"], hours: 480, limit: 450 },
  ]);
  // The minimum still counts everything
  const min = checkConsistency(catalog, plan([["H480"], ["H15"]], { completed: ["H480"] }));
  assert.deepEqual(of("min_hours", min), []);
});

test("max_semesters: a period past the limit with only done subjects is not a problem", () => {
  const catalog = fixture(free("H210", "H60"), { maxSemesters: 1 });
  const over = (codes: string[]) =>
    of("max_semesters", checkConsistency(catalog, plan([["H210"], codes], { completed: ["H60"] })));
  assert.deepEqual(over(["H60"]), []);
  assert.deepEqual(over(["H60", "H210"]), [
    { rule: "max_semesters", level: "problem", column: 1, codes: ["H210"], limit: 1 },
  ]);
});

test("min_hours: below the minimum asks to check, except in the last period with subjects", () => {
  const catalog = fixture(free("H210", "H195", "H60"));
  const min = (semesters: string[][]) => of("min_hours", checkConsistency(catalog, plan(semesters)));
  assert.deepEqual(min([["H210"], ["H60"]]), []);
  assert.deepEqual(min([["H195"], ["H60"], [], []]), [
    { rule: "min_hours", level: "check", column: 0, codes: ["H195"], hours: 195, limit: 210 },
  ]);
  assert.deepEqual(min([[], ["H60"]]).map((f) => f.column), [0]);
});

test("max_semesters: the last allowed period passes, the next one is a problem; trailing empties do not count", () => {
  const catalog = fixture(free("H210"), { maxSemesters: 3 });
  const over = (semesters: string[][]) =>
    of("max_semesters", checkConsistency(catalog, plan(semesters, { currentPeriod: 2, past: [[]] })));
  assert.deepEqual(over([["H210"], ["H210"], []]), []);
  assert.deepEqual(over([["H210"], ["H210"], ["H210"]]), [
    { rule: "max_semesters", level: "problem", column: 3, codes: ["H210"], limit: 3 },
  ]);
});

test("prerequisite: missing is a problem, unpublished asks to check, outside the catalog does not throw", () => {
  const catalog = fixture({ A: [null], B: [null, ["A"]], N: [null, null] });
  assert.deepEqual(of("prerequisite", checkConsistency(catalog, plan([["A"], ["B"]]))), []);
  const found = checkConsistency(catalog, plan([["A", "B", "N", "XXX"]]));
  assert.deepEqual(of("prerequisite", found), [
    { rule: "prerequisite", level: "problem", column: 0, codes: ["B"], missing: ["A"] },
    { rule: "prerequisite", level: "check", column: 0, codes: ["N"] },
  ]);
  assert.deepEqual(of("unknown_subject", found), [
    { rule: "unknown_subject", level: "check", column: 0, codes: ["XXX"] },
  ]);
});

test("prerequisite: only the current period and the future are checked", () => {
  const catalog = fixture({ A: [null], B: [null, ["A"]] });
  const done = plan([["H"]], { currentPeriod: 2, past: [["B"]], completed: ["B"] });
  assert.deepEqual(of("prerequisite", checkConsistency(catalog, done)), []);
});

test("three_periods: three consecutive grade periods pass, a span of four is a problem", () => {
  const catalog = fixture({ A: [1], C: [3], D: [4] });
  const spread = (semesters: string[][], overrides: Partial<Plan> = {}) =>
    of("three_periods", checkConsistency(catalog, plan(semesters, overrides)));
  assert.deepEqual(spread([["A", "C"]]), []);
  assert.deepEqual(spread([["A", "D"]]), [
    { rule: "three_periods", level: "problem", column: 0, codes: ["A", "D"] },
  ]);
  // A subject already taken does not count
  assert.deepEqual(spread([["A", "D"]], { currentPeriod: 2, past: [[]], completed: ["A"] }), []);
});

test("pending_required: only a late required subject that could already be taken", () => {
  const catalog = fixture({ A: [1], B: [2, ["A"]], N: [1, null], C: [3], D: [2] });
  const pending = (semesters: string[][], overrides: Partial<Plan> = {}) =>
    of("pending_required", checkConsistency(catalog, plan(semesters, overrides)));
  // B waits for A, taken in the same column; N has unknown prerequisites; D is not earlier than C
  assert.deepEqual(pending([["A", "D"], ["C"]]), [
    { rule: "pending_required", level: "check", column: 1, codes: ["B"] },
  ]);
  assert.deepEqual(pending([["C"]]).map((f) => f.codes), [["A", "D"]]);
  assert.deepEqual(pending([["A", "D"], ["B", "C"]]), []);
  assert.deepEqual(pending([["C"]], { currentPeriod: 2, past: [["A", "B", "D"]], completed: ["A", "B", "D"] }), []);
});

test("missing_required: a required subject out of the plan is a problem, a failed one too", () => {
  const catalog = fixture({ A: [1], B: [2], E: [null] });
  const missing = (semesters: string[][], overrides: Partial<Plan> = {}) =>
    of("missing_required", checkConsistency(catalog, plan(semesters, overrides)));
  assert.deepEqual(missing([["A"], ["B"]]), []);
  assert.deepEqual(missing([["B"]], { currentPeriod: 2, past: [["A"]] }), [
    { rule: "missing_required", level: "problem", column: null, codes: ["A"] },
  ]);
  assert.deepEqual(missing([["B"]], { currentPeriod: 2, past: [["A"]], completed: ["A"] }), []);
});

test("group_hours: what the data cannot confirm asks to check", () => {
  const groups: Group[] = [
    { id: "OP", name: "Optativas", minHours: 60, maxHours: 120, kind: "list" },
    { id: "NG", name: "Núcleo Geral", minHours: 120, maxHours: 120, kind: "free" },
    { id: "G1", name: "Atividades Complementares", minHours: 0, maxHours: 240, kind: "list" },
  ];
  const catalog = fixture({ H45: [null, [], "OP"], H15: [null, [], "OP"] }, {}, groups);
  const group = (codes: string[]) => of("group_hours", checkConsistency(catalog, plan([codes])));
  const core = { rule: "group_hours", level: "check", column: null, codes: [], group: "NG", hours: 0, limit: 120 };
  assert.deepEqual(group(["H45", "H15"]), [core]);
  assert.deepEqual(group(["H45"]), [
    { rule: "group_hours", level: "check", column: null, codes: ["H45"], group: "OP", hours: 45, limit: 60 },
    core,
  ]);
});

test("group_hours: known subjects outside the pathway fill the general core", () => {
  const core: Group = { id: "7", name: "Núcleo Geral", minHours: 60, maxHours: 120, kind: "free" };
  const other: Group = { id: "NC", name: "Núcleo Complementar", minHours: 300, maxHours: 300, kind: "free" };
  const found = (codes: string[], groups: Group[]) => {
    const catalog = fixture(free("H60_IN"), {}, groups);
    for (const code of ["H45", "H60", "H180"]) catalog.subjects[code] = fixture(free(code)).subjects[code];
    return of("group_hours", checkConsistency(catalog, plan([codes]))).map(({ group, codes, hours, limit }) => [
      group, codes, hours, limit,
    ]);
  };
  // What is in the pathway, or unknown, does not count
  assert.deepEqual(found(["H60_IN", "H45", "XXX999"], [core]), [["7", ["H45"], 45, 60]]);
  assert.deepEqual(found(["H60"], [core]), []);
  assert.deepEqual(found(["H60", "H180"], [core]), [["7", ["H60", "H180"], 240, 120]]);
  // The excess may belong to the complementary core
  assert.deepEqual(found(["H60", "H180"], [core, other]), [["NC", [], 0, 300]]);
  assert.deepEqual(found(["H45"], [{ ...core, name: "Formação Livre" }]), [["7", ["H45"], 45, 60]]);
});

test("unknown limits ask to check instead of staying silent", () => {
  const catalog = fixture(free("H210"), {
    maxSemesters: null, minSemesterHours: null, maxSemesterHours: null,
  });
  const found = checkConsistency(catalog, plan([["H210"], ["H210"]]));
  assert.deepEqual(found.map((f) => [f.rule, f.level, f.column]), [
    ["max_hours", "check", 0],
    ["min_hours", "check", 0],
    ["max_hours", "check", 1],
    ["max_semesters", "check", null],
  ]);
  assert.ok(found.every((f) => f.limit === undefined));
});

function* realPathways() {
  for (const course of real.courses) {
    for (const version of course.versions) {
      for (const pathway of version.pathways) {
        yield { course: course.id, version: version.id, pathway: pathway.id };
      }
    }
  }
}

test("the regular grid of every curriculum has no problem", () => {
  for (const ids of realPathways()) {
    const setup = { ...ids, profiles: [], currentPeriod: 1 };
    const regular = startPlan(real, setup, regularPast(real, setup));
    const problems = checkConsistency(real, regular).filter((f) => f.level === "problem");
    assert.deepEqual(problems, [], `${ids.course} ${ids.version} ${ids.pathway}`);
  }
});

test("random plans never throw and are never changed", () => {
  let seed = 91;
  const random = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
  const codes = [...Object.keys(real.subjects), "XXX999"];
  for (const ids of realPathways()) {
    for (let round = 0; round < 20; round++) {
      const column = () => Array.from({ length: random(8) }, () => codes[random(codes.length)]);
      const past = Array.from({ length: random(4) }, column);
      const semesters = Array.from({ length: random(20) }, column);
      const candidate: Plan = {
        schema: 1, ...ids, profiles: [], currentPeriod: past.length + 1,
        completed: past.flat().filter(() => random(2) === 0),
        ...(random(4) === 0 ? {} : { past }), semesters,
      };
      const before = structuredClone(candidate);
      const columns = checkConsistency(real, candidate).map((f) => f.column ?? Infinity);
      assert.deepEqual(candidate, before);
      assert.deepEqual(columns, [...columns].sort((a, b) => a - b));
    }
  }
});
