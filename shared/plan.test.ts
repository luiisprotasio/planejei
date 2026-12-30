import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addNextPeriod,
  canRemovePeriod,
  changeIntendedCourse,
  checkPlan,
  createPlan,
  emptyPeriod,
  isDone,
  movePeriod,
  placeSubject,
  regularPast,
  removePeriod,
  semesterHours,
  semesterLimit,
  setCompleted,
  setCurrentPeriod,
  startPlan,
  studentAt,
  takeSubject,
  withPast,
} from "./plan.ts";
import type { Catalog, Plan, Setup } from "./types.ts";

const catalog = JSON.parse(
  readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"),
) as Catalog;

/** For the mechanics that do not depend on the minimum: the plans keep exactly the columns they were given. */
const noMinimum = structuredClone(catalog);
for (const course of noMinimum.courses) {
  for (const version of course.versions) version.minSemesters = null;
}
const empty = (count: number): string[][] => Array.from({ length: count }, () => []);

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const entry of Object.values(value as Record<string, unknown>)) {
      deepFreeze(entry);
    }
  }
  return value;
}

function catalogWithNullMaxSemesters(): Catalog {
  return {
    sources: {},
    offerTerms: [],
    courses: [
      {
        id: "novo",
        name: "Curso Futuro",
        versions: [
          {
            id: "2027",
            current: true,
            totalHours: 3000,
            minSemesters: null,
            maxSemesters: null,
            sources: [],
            pathways: [
              {
                id: "01",
                name: "Padrão",
                groups: [],
                subjects: {
                  NOV001: { group: "OB", period: 1, prerequisites: [] },
                  NOV002: { group: "OB", period: 2, prerequisites: ["NOV001"] },
                },
              },
            ],
          },
        ],
      },
    ],
    subjects: {
      NOV001: {
        code: "NOV001",
        name: "Introdução",
        hours: 60,
        hoursSource: null,
        syllabus: null,
        isTopic: false,
        offers: [],
      },
      NOV002: {
        code: "NOV002",
        name: "Continuação",
        hours: null,
        hoursSource: null,
        syllabus: null,
        isTopic: false,
        offers: [],
      },
    },
  };
}

function bccSetup(currentPeriod: number, profiles: string[] = ["software"]): Setup {
  return {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles,
    currentPeriod,
  };
}

function bsiSetup(currentPeriod: number, profiles: string[] = []): Setup {
  return {
    course: "bsi",
    version: "2024",
    pathway: "01",
    profiles,
    currentPeriod,
  };
}

test("createPlan fills completed with prior required subjects for bcc/2024/01 in 4th period", () => {
  const setup = bccSetup(4, ["software", "data-ai"]);
  const plan = createPlan(catalog, setup);

  assert.equal(plan.schema, 1);
  assert.equal(plan.course, "bcc");
  assert.equal(plan.version, "2024");
  assert.equal(plan.pathway, "01");
  assert.deepEqual(plan.profiles, ["software", "data-ai"]);
  assert.equal(plan.currentPeriod, 4);
  assert.equal(plan.completed.length, 15);
  assert.deepEqual(plan.semesters, empty(7));

  const bcc01 = catalog.courses
    .find((c) => c.id === "bcc")!
    .versions.find((v) => v.id === "2024")!
    .pathways.find((p) => p.id === "01")!;
  const expected = Object.entries(bcc01.subjects)
    .filter(([, entry]) => entry.period !== null && entry.period < 4)
    .map(([code]) => code)
    .sort();
  assert.deepEqual([...plan.completed].sort(), expected);

  setup.profiles.push("extra");
  assert.deepEqual(plan.profiles, ["software", "data-ai"]);
});

test("createPlan starts with empty completed in 1st period", () => {
  const plan = createPlan(catalog, bccSetup(1, []));
  assert.deepEqual(plan.completed, []);
  assert.deepEqual(plan.semesters, empty(10));
});

test("createPlan in 12th period of bcc marks all required subjects as completed without error", () => {
  const plan = createPlan(catalog, bccSetup(12));
  const bcc01 = catalog.courses
    .find((c) => c.id === "bcc")!
    .versions.find((v) => v.id === "2024")!
    .pathways.find((p) => p.id === "01")!;
  const allRequired = Object.entries(bcc01.subjects)
    .filter(([, entry]) => entry.period !== null)
    .map(([code]) => code)
    .sort();

  assert.deepEqual([...plan.completed].sort(), allRequired);
  assert.deepEqual(plan.semesters, [[]]);
});

test("createPlan accepts any positive integer currentPeriod when maxSemesters is null", () => {
  const customCatalog = catalogWithNullMaxSemesters();
  const plan = createPlan(customCatalog, {
    course: "novo",
    version: "2027",
    pathway: "01",
    profiles: [],
    currentPeriod: 20,
  });
  assert.deepEqual([...plan.completed].sort(), ["NOV001", "NOV002"]);
  assert.deepEqual(plan.semesters, [[]]);
});

test("createPlan rejects invalid currentPeriod with an error mentioning currentPeriod", () => {
  for (const invalid of [0, -1, 16, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => createPlan(catalog, bsiSetup(invalid)),
      /currentPeriod/,
      `expected error mentioning currentPeriod for ${invalid}`,
    );
  }
});

test("createPlan rejects unknown course, version, pathway or invalid profiles", () => {
  assert.throws(
    () => createPlan(catalog, { ...bccSetup(1), course: "nope" }),
    /course/,
  );
  assert.throws(
    () => createPlan(catalog, { ...bccSetup(1), version: "1999" }),
    /version/,
  );
  assert.throws(
    () => createPlan(catalog, { ...bccSetup(1), pathway: "99" }),
    /pathway/,
  );
  assert.throws(
    () => createPlan(catalog, { ...bccSetup(1), profiles: ["software", "data-ai", "math"] }),
    /profiles/,
  );
  assert.throws(
    () => createPlan(catalog, { ...bccSetup(1), profiles: ["software", "software"] }),
    /profiles/,
  );
});

test("semesterLimit calculates remaining semesters including current period, or null when unknown", () => {
  assert.equal(semesterLimit(catalog, createPlan(catalog, bsiSetup(4))), 12);
  assert.equal(semesterLimit(catalog, createPlan(catalog, bsiSetup(15))), 1);
  assert.equal(semesterLimit(catalog, createPlan(catalog, bccSetup(4))), 14);

  const customCatalog = catalogWithNullMaxSemesters();
  const customPlan = createPlan(customCatalog, {
    course: "novo",
    version: "2027",
    pathway: "01",
    profiles: [],
    currentPeriod: 4,
  });
  assert.equal(semesterLimit(customCatalog, customPlan), null);
});

test("checkPlan enforces prerequisite order: same semester fails, earlier semester passes, removing it fails again", () => {
  // 3rd period of bcc/2024/01 has periods 1-2 completed (including DCC219, prerequisite of DCC221)
  let plan = withPast(catalog, createPlan(catalog, bccSetup(3)));
  plan = addNextPeriod(catalog, plan);

  // DCC206 with DCC221 in the SAME semester (column 2): missing DCC221
  let sameSem = placeSubject(catalog, plan, "DCC221", 2);
  sameSem = placeSubject(catalog, sameSem, "DCC206", 2);
  assert.deepEqual(checkPlan(catalog, sameSem), [
    {
      code: "DCC206",
      semester: 0,
      kind: "missing_prerequisite",
      missing: ["DCC221"],
    },
  ]);

  // DCC221 in semester 0 (column 2) and DCC206 in semester 1 (column 3): satisfied
  const priorSem = placeSubject(catalog, sameSem, "DCC206", 3);
  assert.deepEqual(checkPlan(catalog, priorSem), []);

  // Removing DCC221 from semester 0 causes DCC206 in semester 1 to warn again
  const afterRemove = takeSubject(catalog, priorSem, "DCC221", 2);
  assert.deepEqual(checkPlan(catalog, afterRemove), [
    {
      code: "DCC206",
      semester: 1,
      kind: "missing_prerequisite",
      missing: ["DCC221"],
    },
  ]);

  // Prerequisite in a LATER semester does not satisfy an earlier semester
  let reversed = placeSubject(catalog, plan, "DCC206", 2);
  reversed = placeSubject(catalog, reversed, "DCC221", 3);
  assert.deepEqual(checkPlan(catalog, reversed), [
    {
      code: "DCC206",
      semester: 0,
      kind: "missing_prerequisite",
      missing: ["DCC221"],
    },
  ]);
});

test("checkPlan reports only unsatisfied prerequisites when a subject has multiple and deduplicates repeated topics", () => {
  // DCC207 in bcc/2024/01 requires DCC206 and DCC222 (or find one from catalog)
  const bcc01 = catalog.courses
    .find((c) => c.id === "bcc")!
    .versions.find((v) => v.id === "2024")!
    .pathways.find((p) => p.id === "01")!;
  const [multiCode, multiEntry] = Object.entries(bcc01.subjects).find(
    ([, entry]) => Array.isArray(entry.prerequisites) && entry.prerequisites.length >= 2,
  )!;
  const [firstPrereq, ...restPrereqs] = multiEntry.prerequisites!;

  let plan = withPast(catalog, createPlan(catalog, bccSetup(1)));
  plan = setCompleted(catalog, plan, firstPrereq, true);
  plan = placeSubject(catalog, plan, multiCode, 0);
  plan = placeSubject(catalog, plan, "DCC030", 0);
  plan = placeSubject(catalog, plan, "DCC030", 0);

  assert.deepEqual(checkPlan(catalog, plan), [
    {
      code: multiCode,
      semester: 0,
      kind: "missing_prerequisite",
      missing: restPrereqs,
    },
    {
      code: "DCC030",
      semester: 0,
      kind: "unknown_prerequisite",
      missing: [],
    },
  ]);
});

test("plan referencing an unknown course or version degrades safely without crashing", () => {
  const stalePlan: Plan = {
    schema: 1,
    course: "antigo",
    version: "2010",
    pathway: "01",
    profiles: [],
    currentPeriod: 3,
    completed: [],
    semesters: [["DCC206", "ZZZ999"]],
  };
  assert.equal(semesterLimit(catalog, stalePlan), null);
  assert.equal(addNextPeriod(catalog, stalePlan).semesters.length, 2);
  assert.deepEqual(checkPlan(catalog, stalePlan), [
    { code: "DCC206", semester: 0, kind: "unknown_prerequisite", missing: [] },
    { code: "ZZZ999", semester: 0, kind: "unknown_subject", missing: [] },
  ]);
});

test("checkPlan distinguishes empty prerequisites, null prerequisites, outside-pathway subjects, and unknown codes", () => {
  let plan = withPast(catalog, createPlan(catalog, bccSetup(1)));

  // DCC203 has prerequisites: [] -> no issue
  plan = placeSubject(catalog, plan, "DCC203", 0);
  assert.deepEqual(checkPlan(catalog, plan), []);

  // DCC072 in bcc/2024/01 has prerequisites: null (even though prerequisitesHint exists) -> unknown_prerequisite
  plan = placeSubject(catalog, plan, "DCC072", 0);
  // CAD011 is in catalog.subjects but outside bcc/2024/01 pathway -> unknown_prerequisite
  plan = placeSubject(catalog, plan, "CAD011", 0);
  // ZZZ999 is not in catalog.subjects -> unknown_subject
  plan = placeSubject(catalog, plan, "ZZZ999", 0);
  // Prototype key must not match Object.prototype
  plan = placeSubject(catalog, plan, "toString", 0);

  assert.deepEqual(checkPlan(catalog, plan), [
    { code: "DCC072", semester: 0, kind: "unknown_prerequisite", missing: [] },
    { code: "CAD011", semester: 0, kind: "unknown_prerequisite", missing: [] },
    { code: "ZZZ999", semester: 0, kind: "unknown_subject", missing: [] },
    { code: "toString", semester: 0, kind: "unknown_subject", missing: [] },
  ]);
});

test("semesterHours sums known hours and counts subjects with unknown hours or missing from catalog", () => {
  assert.deepEqual(semesterHours(catalog, []), { known: 0, unknown: 0 });
  // DCC206 (60h), DCC221 (60h), DCC097 (hours: null), ZZZ999 (not in catalog), toString (proto key)
  assert.deepEqual(
    semesterHours(catalog, ["DCC206", "DCC221", "DCC097", "ZZZ999", "toString"]),
    { known: 120, unknown: 3 },
  );
  // Repeated topic subject counts each instance
  assert.deepEqual(semesterHours(catalog, ["DCC030", "DCC030"]), {
    known: 120,
    unknown: 0,
  });
});

test("studentAt treats earlier semesters as completed and current onward as planned", () => {
  let plan = withPast(catalog, createPlan(catalog, bccSetup(1, ["software"])));
  plan = addNextPeriod(catalog, plan);
  plan = addNextPeriod(catalog, plan);
  plan = setCompleted(catalog, plan, "DCC203", true);
  plan = placeSubject(catalog, plan, "DCC219", 0);
  plan = placeSubject(catalog, plan, "DCC221", 1);
  plan = placeSubject(catalog, plan, "DCC206", 2);

  assert.deepEqual(studentAt(plan, 0), {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    completed: ["DCC203"],
    planned: ["DCC219", "DCC221", "DCC206"],
  });

  assert.deepEqual(studentAt(plan, 1), {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    completed: ["DCC203", "DCC219"],
    planned: ["DCC221", "DCC206"],
  });

  assert.deepEqual(studentAt(plan, 2), {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    completed: ["DCC203", "DCC219", "DCC221"],
    planned: ["DCC206"],
  });

  assert.throws(() => studentAt(plan, -1), /semester/);
  assert.throws(() => studentAt(plan, plan.semesters.length), /semester/);
  assert.throws(() => studentAt(plan, 0.5), /semester/);
});

test("no function mutates the received plan", () => {
  const base: Plan = deepFreeze({
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    currentPeriod: 4,
    completed: ["DCC203", "DCC219"],
    semesters: [["DCC221"], ["DCC206"]],
  });
  const snapshot = structuredClone(base);

  semesterLimit(catalog, base);
  withPast(catalog, base);
  addNextPeriod(catalog, base);
  movePeriod(catalog, base, 0, 1);
  removePeriod(catalog, base, 3);
  placeSubject(catalog, base, "DCC206", 3);
  placeSubject(catalog, base, "DCC030", 4);
  takeSubject(catalog, base, "DCC221", 3);
  setCompleted(catalog, base, "DCC221", true);
  setCompleted(catalog, base, "DCC203", false);
  checkPlan(catalog, base);
  const student = studentAt(base, 1);
  student.profiles.push("math");
  student.completed.push("FAKE");
  student.planned.push("FAKE");

  assert.deepEqual(base, snapshot);
});

test("createPlan handles computing core entry and omits entry for direct courses", () => {
  const direct = createPlan(catalog, bccSetup(2));
  assert.equal("entry" in direct, false);

  const core = createPlan(catalog, {
    course: "computacao",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    currentPeriod: 2,
  });
  assert.equal(core.entry, "computacao");
  assert.equal(core.completed.length, 5);
  assert.equal(semesterLimit(catalog, core), null);

  const intendedFromSetup = createPlan(catalog, {
    course: "bcc",
    version: "2024",
    pathway: "01",
    entry: "computacao",
    profiles: ["data-ai"],
    currentPeriod: 2,
  });
  assert.equal(intendedFromSetup.entry, "computacao");
  assert.equal(intendedFromSetup.course, "bcc");

  assert.throws(
    () =>
      createPlan(catalog, {
        ...bccSetup(1),
        entry: "bcc" as "computacao",
      }),
    /entry/,
  );
  assert.throws(
    () =>
      createPlan(catalog, {
        course: "bec",
        version: "2025",
        pathway: "01-01",
        entry: "computacao",
        profiles: [],
        currentPeriod: 1,
      }),
    /entry/,
  );
});

test("changeIntendedCourse keeps the curriculum when the core has it, and falls back when it does not", () => {
  const setup = { course: "computacao", version: "2026", pathway: "01", entry: "computacao" as const, profiles: [], currentPeriod: 4 };
  const core = startPlan(catalog, setup, regularPast(catalog, setup));
  assert.deepEqual(core.past?.map((codes) => codes.length), [5, 5, 5]);
  const toBsi = changeIntendedCourse(catalog, core, "bsi");
  assert.equal(toBsi.version, "2026");
  assert.ok(toBsi.semesters[0].includes("DCC222"));
  assert.equal(changeIntendedCourse(catalog, toBsi, "bcc").version, "2026");
  assert.equal(changeIntendedCourse(catalog, { ...toBsi, version: "2019" }, "bcc").version, "2024");
});

test("changeIntendedCourse round-trips across computacao, bcc and bsi keeping exclusive subjects and extra semesters", () => {
  const base = createPlan(catalog, {
    course: "computacao",
    version: "2024",
    pathway: "01",
    entry: "computacao",
    profiles: ["software", "data-ai"],
    currentPeriod: 2,
  });
  // 16 semesters total: exceeds bsi limit (15 - 2 + 1 = 14) and even bsi maxSemesters (15).
  // Include a subject exclusive to bcc (MAT034) and one exclusive to bsi (TGI004).
  const original: Plan = {
    ...base,
    completed: [...base.completed, "CAD163"],
    semesters: [["MAT034"], ["TGI004"], ...Array.from({ length: 14 }, () => [])],
  };

  const toBcc = changeIntendedCourse(catalog, original, "bcc");
  assert.equal(toBcc.course, "bcc");
  assert.equal(toBcc.version, "2024");
  assert.equal(toBcc.pathway, "01");
  assert.equal(toBcc.entry, "computacao");
  assert.equal(toBcc.currentPeriod, 2);
  assert.deepEqual(toBcc.profiles, original.profiles);
  assert.deepEqual(toBcc.completed, original.completed);
  assert.deepEqual(toBcc.semesters, original.semesters);

  const toBsi = changeIntendedCourse(catalog, toBcc, "bsi");
  assert.equal(toBsi.course, "bsi");
  assert.equal(toBsi.version, "2024");
  assert.equal(toBsi.pathway, "01");
  assert.equal(toBsi.entry, "computacao");
  assert.equal(toBsi.semesters.length, 16);
  assert.deepEqual(toBsi.completed, original.completed);
  assert.deepEqual(toBsi.semesters, original.semesters);
  // Already above bsi semester limit: addNextPeriod keeps all 16 semesters without adding another.
  assert.equal(addNextPeriod(catalog, toBsi), toBsi);

  const backToCore = changeIntendedCourse(catalog, toBsi, "computacao");
  assert.deepEqual(backToCore, original);

  // Also round-trip starting from bcc -> bsi -> computacao -> bcc
  const roundTripBcc = changeIntendedCourse(
    catalog,
    changeIntendedCourse(catalog, changeIntendedCourse(catalog, toBcc, "bsi"), "computacao"),
    "bcc",
  );
  assert.deepEqual(roundTripBcc, toBcc);
});

test("changeIntendedCourse rejects plans without computing core entry or invalid target course", () => {
  const directBcc = createPlan(catalog, bccSetup(2));
  assert.throws(() => changeIntendedCourse(catalog, directBcc, "bsi"), /entry/);

  const coreWithoutEntry: Plan = {
    schema: 1,
    course: "computacao",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 1,
    completed: [],
    semesters: [[]],
  };
  assert.throws(() => changeIntendedCourse(catalog, coreWithoutEntry, "bcc"), /entry/);

  const validCore = createPlan(catalog, {
    course: "computacao",
    version: "2024",
    pathway: "01",
    entry: "computacao",
    profiles: [],
    currentPeriod: 1,
  });
  assert.throws(
    () => changeIntendedCourse(catalog, validCore, "bec" as "bcc"),
    /course/,
  );
});

test("changeIntendedCourse does not mutate the received plan and isolates returned arrays", () => {
  const base: Plan = deepFreeze({
    schema: 1,
    course: "computacao",
    version: "2024",
    pathway: "01",
    entry: "computacao",
    profiles: ["software"],
    currentPeriod: 2,
    completed: ["DCC203"],
    semesters: [["DCC219"], ["MAT034"]],
  });
  const snapshot = structuredClone(base);

  const changed = changeIntendedCourse(catalog, base, "bcc");
  changed.profiles.push("math");
  changed.completed.push("FAKE");
  changed.semesters[0].push("FAKE");
  changed.semesters.push([]);

  assert.deepEqual(base, snapshot);
});

test("withPast returns the same object when past already exists", () => {
  const plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  assert.equal(withPast(catalog, plan), plan);

  const firstPeriod = startPlan(catalog, bccSetup(1), []);
  assert.equal(withPast(catalog, firstPeriod), firstPeriod);
});

test("withPast migrates legacy 4th-period plan distributing completed subjects and keeping electives and unknown codes", () => {
  const legacyBase = createPlan(catalog, bccSetup(4));
  const legacy: Plan = deepFreeze({
    ...legacyBase,
    // DCC072: elective (period null); DCC206: period 4 (= current); DCC207: period 5 (> current); OLD001 & toString: unknown
    completed: [...legacyBase.completed, "DCC072", "DCC206", "DCC207", "OLD001", "toString"],
    semesters: [["DCC006"]],
  });

  const migrated = withPast(catalog, legacy);
  assert.notEqual(migrated, legacy);
  assert.equal(migrated.past?.length, 3);

  const bcc01 = catalog.courses
    .find((c) => c.id === "bcc")!
    .versions.find((v) => v.id === "2024")!
    .pathways.find((p) => p.id === "01")!;
  for (const period of [1, 2, 3]) {
    const expected = Object.entries(bcc01.subjects)
      .filter(([, entry]) => entry.period === period)
      .map(([code]) => code)
      .sort();
    for (const code of expected) {
      assert.ok(migrated.past![period - 1].includes(code), `${code} should be in period ${period}`);
    }
  }

  for (const code of ["DCC072", "DCC206", "DCC207", "OLD001", "toString"]) {
    assert.ok(migrated.past![2].includes(code), `${code} should fall into last past period`);
  }
  assert.equal(migrated.past!.flat().length, legacy.completed.length);
  assert.deepEqual(migrated.completed, legacy.completed);
  assert.deepEqual(migrated.semesters, [["DCC006"], ...empty(6)]);
});

test("withPast migrates legacy 1st-period plan placing completed subjects at the start of current column without duplicates", () => {
  const legacy: Plan = deepFreeze({
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    currentPeriod: 1,
    completed: ["DCC072", "DCC203", "OLD001"],
    semesters: [["DCC203", "DCC638"]],
  });

  const migrated = withPast(catalog, legacy);
  assert.deepEqual(migrated.past, []);
  assert.deepEqual(migrated.semesters, [["DCC072", "OLD001", "DCC203", "DCC638"], ...empty(9)]);
  assert.deepEqual(migrated.completed, ["DCC072", "DCC203", "OLD001"]);
  assert.equal(withPast(catalog, migrated), migrated);
});

test("regularPast builds one column per past period without enforcing maxSemesters", () => {
  assert.deepEqual(regularPast(catalog, bccSetup(1)), []);

  const bcc4 = regularPast(catalog, bccSetup(4));
  assert.equal(bcc4.length, 3);
  assert.equal(bcc4[0].length, 5);
  assert.equal(bcc4[1].length, 5);
  assert.equal(bcc4[2].length, 5);

  const core12 = regularPast(catalog, {
    course: "computacao",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 12,
  });
  assert.equal(core12.length, 11);
  assert.equal(core12.slice(0, 3).flat().length, 15);
  assert.deepEqual(core12.slice(3), Array.from({ length: 8 }, () => []));

  const bcc30 = regularPast(catalog, bccSetup(30));
  assert.equal(bcc30.length, 29);
  assert.equal(bcc30.flat().length, 34);
  assert.deepEqual(bcc30.slice(10), Array.from({ length: 19 }, () => []));

  assert.throws(() => regularPast(catalog, bccSetup(0)), /currentPeriod/);
  assert.throws(() => regularPast(catalog, bccSetup(2.5)), /currentPeriod/);
});

test("startPlan puts every required subject once and in order across all courses, versions and pathways", () => {
  assert.equal(catalog.courses.length, 6);

  for (const course of catalog.courses) {
    for (const version of course.versions) {
      for (const pathway of version.pathways) {
        const required = Object.entries(pathway.subjects).filter(
          ([, entry]) => entry.period !== null,
        );
        const expectedCodes = required.map(([code]) => code).sort();

        for (const period of [1, 4, 30]) {
          const setup: Setup = {
            course: course.id,
            version: version.id,
            pathway: pathway.id,
            profiles: [],
            currentPeriod: period,
          };
          const past = regularPast(catalog, setup);
          const plan = startPlan(catalog, setup, past);

          assert.equal(plan.currentPeriod, period);
          assert.equal(plan.past?.length, period - 1);
          assert.ok(plan.semesters.length >= 1);

          const columns = [...plan.past!, ...plan.semesters];
          const placed = columns.flat();
          assert.equal(
            new Set(placed).size,
            placed.length,
            `duplicate subject in ${course.id}/${version.id}/${pathway.id} period ${period}`,
          );
          assert.deepEqual(
            [...placed].sort(),
            expectedCodes,
            `mismatch in ${course.id}/${version.id}/${pathway.id} period ${period}`,
          );

          for (let col = 0; col < columns.length; col++) {
            for (const code of columns[col]) {
              assert.equal(
                pathway.subjects[code].period,
                col + 1,
                `${code} in wrong column for ${course.id}/${version.id}/${pathway.id} period ${period}`,
              );
            }
          }
        }
      }
    }
  }
});

test("startPlan handles period 12 in computacao, period 30, extra past periods, skipped requireds, explicit completed, and unknown codes", () => {
  // Period 12 in computacao -> 11 past periods, single empty current semester
  const coreSetup: Setup = {
    course: "computacao",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 12,
  };
  const core12 = startPlan(catalog, coreSetup, regularPast(catalog, coreSetup));
  assert.equal(core12.entry, "computacao");
  assert.equal(core12.currentPeriod, 12);
  assert.equal(core12.past?.length, 11);
  assert.deepEqual(core12.semesters, [[]]);
  assert.equal(core12.completed.length, 15);

  // Extra past period pushes the remaining regular grid ahead; omitted earlier required is not auto-inserted
  const setup4 = bccSetup(4);
  const basePast = regularPast(catalog, setup4);
  const withoutDcc219 = basePast.map((col, idx) =>
    idx === 1 ? col.filter((code) => code !== "DCC219") : [...col],
  );
  const pushedPast = [...withoutDcc219, ["OLD999", "toString"]];
  const pushed = startPlan(catalog, setup4, pushedPast);

  assert.equal(pushed.currentPeriod, 5);
  assert.equal(pushed.past?.length, 4);
  assert.deepEqual(pushed.past![3], ["OLD999", "toString"]);
  assert.ok(pushed.completed.includes("OLD999"));
  assert.ok(pushed.completed.includes("toString"));
  // Grid resumes at min(4, 5) = 4, so semesters[0] (5th period) gets 4th-period requireds
  assert.ok(pushed.semesters[0].includes("DCC206"));
  assert.equal(pushed.semesters.length, 7);
  // Missing 2nd-period required DCC219 is NOT auto-inserted into semesters
  assert.ok(!pushed.semesters.flat().includes("DCC219"));
  assert.ok(!pushed.completed.includes("DCC219"));

  // Removing a past period resumes at past.length + 1
  const shorter = startPlan(catalog, setup4, basePast.slice(0, 2));
  assert.equal(shorter.currentPeriod, 3);
  assert.ok(shorter.semesters[0].includes("DCC221"));

  // Removing all past periods resumes at 1st period
  const emptyPast = startPlan(catalog, setup4, []);
  assert.equal(emptyPast.currentPeriod, 1);
  assert.deepEqual(emptyPast.past, []);
  assert.ok(emptyPast.semesters[0].includes("DCC203"));
  assert.equal(emptyPast.semesters.length, 10);

  // Explicit completed omits a failed subject in past, yet that subject is not duplicated into semesters
  const pastWithPeriod4 = [...basePast, ["DCC206"]];
  const failedDcc206 = startPlan(
    catalog,
    setup4,
    pastWithPeriod4,
    basePast.flat(),
  );
  assert.ok(!failedDcc206.completed.includes("DCC206"));
  assert.ok(failedDcc206.past![3].includes("DCC206"));
  assert.ok(!failedDcc206.semesters.flat().includes("DCC206"));
});

test("placeSubject moves regular subjects, toggles completed by column, repeats topics, and normalizes legacy plans", () => {
  let plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  // Move DCC206 from current column (3) to past column (2) -> becomes completed
  assert.ok(plan.semesters[0].includes("DCC206"));
  assert.ok(!plan.completed.includes("DCC206"));
  plan = placeSubject(catalog, plan, "DCC206", 2);
  assert.ok(plan.past![2].includes("DCC206"));
  assert.ok(!plan.semesters[0].includes("DCC206"));
  assert.ok(plan.completed.includes("DCC206"));

  // Move DCC206 from past column (2) to future column (4) -> leaves past and completed
  plan = placeSubject(catalog, plan, "DCC206", 4);
  assert.ok(!plan.past![2].includes("DCC206"));
  assert.ok(plan.semesters[1].includes("DCC206"));
  assert.ok(!plan.completed.includes("DCC206"));

  // Topics repeat across past and future columns; past marks completed and future keeps completed
  plan = placeSubject(catalog, plan, "DCC030", 1);
  assert.ok(plan.past![1].includes("DCC030"));
  assert.ok(plan.completed.includes("DCC030"));
  plan = placeSubject(catalog, plan, "DCC030", 3);
  plan = placeSubject(catalog, plan, "DCC030", 3);
  assert.equal(plan.past![1].filter((c) => c === "DCC030").length, 1);
  assert.equal(plan.semesters[0].filter((c) => c === "DCC030").length, 2);
  assert.ok(plan.completed.includes("DCC030"));

  // Legacy plan without past is normalized automatically
  const legacy = createPlan(catalog, bccSetup(3));
  const placed = placeSubject(catalog, legacy, "DCC221", 2);
  assert.equal(placed.past?.length, 2);
  assert.deepEqual(placed.semesters, [["DCC221"], ...empty(7)]);

  assert.throws(() => placeSubject(catalog, plan, "DCC206", -1), /column/);
  assert.throws(() => placeSubject(catalog, plan, "DCC206", 99), /column/);
  assert.throws(() => placeSubject(catalog, plan, "   ", 0), /code/);
});

test("takeSubject removes one instance and updates completed cleanly for regular subjects and topics", () => {
  let plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  // Taking from past column removes from past and completed
  plan = takeSubject(catalog, plan, "DCC203", 0);
  assert.ok(!plan.past![0].includes("DCC203"));
  assert.ok(!plan.completed.includes("DCC203"));

  // Taking a completed subject from current column also removes from completed
  plan = setCompleted(catalog, plan, "DCC206", true);
  plan = takeSubject(catalog, plan, "DCC206", 3);
  assert.ok(!plan.semesters[0].includes("DCC206"));
  assert.ok(!plan.completed.includes("DCC206"));

  // Topic in past and future: taking future one keeps completed; taking past one clears completed
  plan = placeSubject(catalog, plan, "DCC030", 0);
  plan = placeSubject(catalog, plan, "DCC030", 3);
  plan = placeSubject(catalog, plan, "DCC030", 3);
  plan = takeSubject(catalog, plan, "DCC030", 3);
  assert.equal(plan.semesters[0].filter((c) => c === "DCC030").length, 1);
  assert.ok(plan.completed.includes("DCC030"));

  plan = takeSubject(catalog, plan, "DCC030", 0);
  assert.ok(!plan.past![0].includes("DCC030"));
  assert.ok(!plan.completed.includes("DCC030"));
  assert.equal(plan.semesters[0].filter((c) => c === "DCC030").length, 1);

  // Taking missing code is a no-op
  assert.equal(takeSubject(catalog, plan, "ZZZ999", 0), plan);
  assert.throws(() => takeSubject(catalog, plan, "DCC203", -1), /column/);
});

test("setCompleted toggles only completed without moving columns, including on legacy plans", () => {
  const plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  const unchecked = setCompleted(catalog, plan, "DCC221", false);
  assert.ok(!unchecked.completed.includes("DCC221"));
  assert.deepEqual(unchecked.past, plan.past);
  assert.deepEqual(unchecked.semesters, plan.semesters);

  const checkedFuture = setCompleted(catalog, unchecked, "DCC206", true);
  assert.ok(checkedFuture.completed.includes("DCC206"));
  assert.deepEqual(checkedFuture.past, plan.past);
  assert.deepEqual(checkedFuture.semesters, plan.semesters);

  // On legacy plan without past, unchecking a past subject keeps it in its past column
  const legacy = createPlan(catalog, bccSetup(4));
  const legacyUnchecked = setCompleted(catalog, legacy, "DCC221", false);
  assert.ok(!legacyUnchecked.completed.includes("DCC221"));
  assert.ok(legacyUnchecked.past![2].includes("DCC221"));
});

test("addNextPeriod respects semesterLimit", () => {
  // Normal BSI plan at period 4 starts with periods 4..9 (6 semesters); limit is 12
  let freshBsi = startPlan(catalog, bsiSetup(4), regularPast(catalog, bsiSetup(4)));
  for (let i = 0; i < 20; i++) {
    freshBsi = addNextPeriod(catalog, freshBsi);
  }
  assert.equal(freshBsi.semesters.length, 12);
  assert.equal(addNextPeriod(catalog, freshBsi), freshBsi);

  // Course with null maxSemesters (computacao) keeps adding
  let core = startPlan(
    catalog,
    { course: "computacao", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 },
    regularPast(catalog, {
      course: "computacao",
      version: "2024",
      pathway: "01",
      profiles: [],
      currentPeriod: 4,
    }),
  );
  for (let i = 0; i < 20; i++) {
    core = addNextPeriod(catalog, core);
  }
  assert.equal(core.semesters.length, 21);
});

test("removePeriod drops subjects, shifts currentPeriod on past removal, promotes next on current removal, and never takes out the only current one", () => {
  const base = startPlan(noMinimum, bccSetup(4), regularPast(noMinimum, bccSetup(4)));

  // Remove past period 0 -> drops period 1 subjects and decreases currentPeriod to 3
  const dropPast = removePeriod(noMinimum, base, 0);
  assert.equal(dropPast.currentPeriod, 3);
  assert.equal(dropPast.past?.length, 2);
  for (const code of base.past![0]) {
    assert.ok(!dropPast.completed.includes(code));
  }
  assert.deepEqual(dropPast.semesters, base.semesters);

  // Remove current period (column 3) -> next period becomes current, currentPeriod stays 4
  const dropCurrent = removePeriod(noMinimum, base, 3);
  assert.equal(dropCurrent.currentPeriod, 4);
  assert.deepEqual(dropCurrent.past, base.past);
  assert.deepEqual(dropCurrent.semesters, base.semesters.slice(1));

  // The only current period stays, alone or after past ones: emptying it is another action.
  const single: Plan = {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 1,
    completed: ["DCC203"],
    past: [],
    semesters: [["DCC203", "DCC638"]],
  };
  assert.equal(removePeriod(noMinimum, single, 0), single);

  const onlyCurrent: Plan = { ...base, semesters: [["DCC206"]] };
  assert.equal(removePeriod(noMinimum, onlyCurrent, 3), onlyCurrent);

  assert.throws(() => removePeriod(noMinimum, base, -1), /column/);
  assert.throws(() => removePeriod(noMinimum, base, 10), /column/);
});

test("checkPlan and studentAt respect completed subjects in current/future columns and unchecked subjects in past columns", () => {
  let plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  // Uncheck DCC221 (in past column 2): it must stop unlocking DCC206 (in current column 3 / semester 0)
  plan = setCompleted(catalog, plan, "DCC221", false);
  const issuesAfterUncheck = checkPlan(catalog, plan);
  assert.ok(
    issuesAfterUncheck.some(
      (issue) =>
        issue.code === "DCC206" &&
        issue.semester === 0 &&
        issue.kind === "missing_prerequisite" &&
        issue.missing.includes("DCC221"),
    ),
  );
  assert.ok(!studentAt(plan, 0).completed.includes("DCC221"));

  // Mark DCC206 (in current column / semester 0) as completed: no warning for DCC206 and excluded from planned
  const doneInCurrent = setCompleted(catalog, plan, "DCC206", true);
  assert.ok(!checkPlan(catalog, doneInCurrent).some((issue) => issue.code === "DCC206"));
  assert.ok(!studentAt(doneInCurrent, 0).planned.includes("DCC206"));
  assert.ok(studentAt(doneInCurrent, 0).completed.includes("DCC206"));
  assert.equal(
    studentAt(doneInCurrent, 1).completed.filter((c) => c === "DCC206").length,
    1,
  );

  // Completed unknown code in current semester also produces no warning
  const unknownDone = setCompleted(
    catalog,
    placeSubject(catalog, plan, "ZZZ999", 3),
    "ZZZ999",
    true,
  );
  assert.ok(!checkPlan(catalog, unknownDone).some((issue) => issue.code === "ZZZ999"));

  // Repeated topic completed in past and placed again in current column stays planned and checked
  let withTopic = placeSubject(catalog, plan, "DCC030", 0);
  withTopic = placeSubject(catalog, withTopic, "DCC030", 3);
  assert.equal(isDone(withTopic, "DCC030", 0), true);
  assert.equal(isDone(withTopic, "DCC030", 3), false);
  assert.equal(isDone(doneInCurrent, "DCC206", 3), true);
  assert.equal(isDone(plan, "DCC221", 2), false);
  assert.ok(studentAt(withTopic, 0).planned.includes("DCC030"));
  assert.ok(studentAt(withTopic, 0).completed.includes("DCC030"));
  assert.ok(
    checkPlan(catalog, withTopic).some(
      (issue) =>
        issue.code === "DCC030" &&
        issue.semester === 0 &&
        issue.kind === "unknown_prerequisite",
    ),
  );

  // Plan without past: nothing in semesters counts as done, matching legacy behavior
  const legacyBase = createPlan(catalog, bccSetup(4));
  const legacyTopic: Plan = {
    ...legacyBase,
    completed: [...legacyBase.completed, "DCC030"],
    semesters: [["DCC030"]],
  };
  assert.equal(isDone(legacyTopic, "DCC030", 0), false);
  assert.ok(studentAt(legacyTopic, 0).planned.includes("DCC030"));
  assert.ok(
    checkPlan(catalog, legacyTopic).some(
      (issue) =>
        issue.code === "DCC030" &&
        issue.semester === 0 &&
        issue.kind === "unknown_prerequisite",
    ),
  );

  assert.throws(() => isDone(withTopic, "DCC030", -1), /column/);
  assert.throws(() => isDone(withTopic, "DCC030", 99), /column/);
});

test("changeIntendedCourse fills missing 4th+ period requireds when plan has past, preserves past, and leaves legacy plans unchanged", () => {
  // Without past (legacy): does not auto-fill
  const legacyCore = createPlan(catalog, {
    course: "computacao",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    currentPeriod: 4,
  });
  const legacyToBcc = changeIntendedCourse(catalog, legacyCore, "bcc");
  assert.equal("past" in legacyToBcc, false);
  assert.deepEqual(legacyToBcc.semesters, empty(7));

  // With past at 4th period: fills BCC periods 4..10 into semesters[0..6]
  const core4Setup: Setup = {
    course: "computacao",
    version: "2024",
    pathway: "01",
    profiles: ["software"],
    currentPeriod: 4,
  };
  let core4 = startPlan(catalog, core4Setup, regularPast(catalog, core4Setup));
  // Pre-place DCC206 in current column so it must not be duplicated
  core4 = placeSubject(catalog, core4, "DCC206", 3);
  const bcc4 = changeIntendedCourse(catalog, core4, "bcc");
  assert.deepEqual(bcc4.past, core4.past);
  assert.equal(bcc4.semesters.length, 7);
  assert.equal(bcc4.semesters.flat().filter((c) => c === "DCC206").length, 1);
  // 10th period of BCC (DCC009) lands in column 9 (semesters[6])
  assert.ok(bcc4.semesters[6].includes("DCC009"));

  // Switching between BCC and BSI fills nothing and preserves past
  const bccToBsi = changeIntendedCourse(catalog, bcc4, "bsi");
  assert.deepEqual(bccToBsi.past, bcc4.past);
  assert.deepEqual(bccToBsi.semesters, bcc4.semesters);

  // With past at 2nd period: semesters[0]=2nd, [1]=3rd, fills BCC 4th..10th into semesters[2..8]
  const core2Setup: Setup = { ...core4Setup, currentPeriod: 2 };
  const core2 = startPlan(catalog, core2Setup, regularPast(catalog, core2Setup));
  const bcc2 = changeIntendedCourse(catalog, core2, "bcc");
  assert.equal(bcc2.past?.length, 1);
  assert.equal(bcc2.semesters.length, 9);
  assert.ok(bcc2.semesters[2].includes("DCC206"));
  assert.ok(bcc2.semesters[8].includes("DCC009"));

  // With past at 5th period: continues one period per column from current (semesters[0]..semesters[6])
  const core5Setup: Setup = { ...core4Setup, currentPeriod: 5 };
  const core5 = startPlan(catalog, core5Setup, regularPast(catalog, core5Setup));
  const bcc5 = changeIntendedCourse(catalog, core5, "bcc");
  assert.equal(bcc5.past?.length, 4);
  assert.equal(bcc5.semesters.length, 7); // periods 4..10 -> 5th..11th
  assert.ok(bcc5.semesters[0].includes("DCC206")); // period 4 -> current (5th)
  assert.ok(!bcc5.semesters[0].includes("DCC207")); // period 5 does not pile into current
  assert.ok(bcc5.semesters[1].includes("DCC207")); // period 5 -> 6th
  assert.ok(bcc5.semesters[2].includes("DCC094")); // period 6 -> 7th
  assert.ok(bcc5.semesters[6].includes("DCC009")); // period 10 -> 11th

  // With past at 12th period: continues one period per column from current without piling all 19 into current
  const core12Setup: Setup = { ...core4Setup, currentPeriod: 12 };
  const core12 = startPlan(catalog, core12Setup, regularPast(catalog, core12Setup));
  const bcc12 = changeIntendedCourse(catalog, core12, "bcc");
  assert.equal(bcc12.past?.length, 11);
  assert.equal(bcc12.semesters.length, 7); // periods 4..10 -> 12th..18th
  assert.ok(bcc12.semesters[0].includes("DCC206"));
  assert.ok(!bcc12.semesters[0].includes("DCC207"));
  assert.ok(bcc12.semesters[1].includes("DCC207"));
  assert.ok(bcc12.semesters[6].includes("DCC009"));
  assert.equal(new Set(bcc12.semesters.flat()).size, bcc12.semesters.flat().length);

  const bsi12 = changeIntendedCourse(catalog, core12, "bsi");
  assert.equal(bsi12.past?.length, 11);
  assert.equal(bsi12.semesters.length, 6); // periods 4..9 -> 12th..17th
  assert.ok(bsi12.semesters[0].includes("DCC206"));
  assert.ok(bsi12.semesters[0].includes("TGI004"));
  assert.equal(new Set(bsi12.semesters.flat()).size, bsi12.semesters.flat().length);
});

test("plan mutators do not mutate a plan with past", () => {
  const base = deepFreeze(
    startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4))),
  );
  const snapshot = structuredClone(base);

  withPast(catalog, base);
  placeSubject(catalog, base, "DCC072", 0);
  placeSubject(catalog, base, "DCC206", 2);
  takeSubject(catalog, base, "DCC203", 0);
  isDone(base, "DCC203", 0);
  setCompleted(catalog, base, "DCC203", false);
  movePeriod(catalog, base, 0, 1);
  movePeriod(catalog, base, 3, 2);
  movePeriod(catalog, base, 4, 1);
  addNextPeriod(catalog, base);
  removePeriod(catalog, base, 0);
  removePeriod(catalog, base, 3);

  assert.deepEqual(base, snapshot);
});

test("setCurrentPeriod advances and rewinds while preserving unchecked past subjects and topics", () => {
  const base: Plan = {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 3,
    completed: ["DCC203", "DCC219"],
    past: [["DCC203"], ["DCC219"]],
    semesters: [["DCC221"], ["DCC206"], ["DCC207"]],
  };

  // Same period returns the exact same plan reference
  assert.equal(setCurrentPeriod(noMinimum, base, 3), base);

  // Out of bounds throws RangeError
  assert.throws(() => setCurrentPeriod(noMinimum, base, 0), RangeError);
  assert.throws(() => setCurrentPeriod(noMinimum, base, 6), RangeError);
  assert.throws(() => setCurrentPeriod(noMinimum, base, 2.5), RangeError);

  // Advance 3 -> 5: periods 3 and 4 become past, already-past unchecked stays unchecked
  const failed = setCompleted(noMinimum, base, "DCC203", false);
  const advanced = setCurrentPeriod(noMinimum, failed, 5);
  assert.equal(advanced.currentPeriod, 5);
  assert.deepEqual(advanced.past, [["DCC203"], ["DCC219"], ["DCC221"], ["DCC206"]]);
  assert.deepEqual(advanced.semesters, [["DCC207"]]);
  assert.ok(!advanced.completed.includes("DCC203"));
  assert.ok(advanced.completed.includes("DCC219"));
  assert.ok(advanced.completed.includes("DCC221"));
  assert.ok(advanced.completed.includes("DCC206"));

  // Rewind 5 -> 2: periods 2, 3, 4 leave past, period 1 unchecked stays unchecked
  const rewound = setCurrentPeriod(noMinimum, advanced, 2);
  assert.equal(rewound.currentPeriod, 2);
  assert.deepEqual(rewound.past, [["DCC203"]]);
  assert.deepEqual(rewound.semesters, [["DCC219"], ["DCC221"], ["DCC206"], ["DCC207"]]);
  assert.deepEqual(rewound.completed, []);

  // Rewind with topic in multiple past periods: stays completed if one remains in past
  const withTopics: Plan = {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 4,
    completed: ["DCC030", "DCC203"],
    past: [["DCC030"], ["DCC203"], ["DCC030"]],
    semesters: [["DCC221"]],
  };
  const backOne = setCurrentPeriod(noMinimum, withTopics, 3);
  assert.ok(backOne.completed.includes("DCC030"));
  assert.equal(isDone(backOne, "DCC030", 0), true);
  assert.equal(isDone(backOne, "DCC030", 2), false);

  // Legacy plan without past (1st period, last period, over max)
  const legacy1 = createPlan(noMinimum, bccSetup(1));
  assert.equal(setCurrentPeriod(noMinimum, legacy1, 1), legacy1);

  const legacy3: Plan = {
    ...createPlan(noMinimum, bccSetup(3)),
    semesters: [["DCC221"], ["DCC206"]],
  };
  const legacyAdvanced = setCurrentPeriod(noMinimum, legacy3, 4);
  assert.equal(legacyAdvanced.currentPeriod, 4);
  assert.equal(legacyAdvanced.past?.length, 3);
  assert.ok(legacyAdvanced.completed.includes("DCC221"));

  const overMax: Plan = {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 18,
    completed: [],
    past: Array.from({ length: 17 }, () => []),
    semesters: [["DCC221"]],
  };
  const overMoved = setCurrentPeriod(noMinimum, overMax, 18);
  assert.equal(overMoved, overMax);
  const overBack = setCurrentPeriod(noMinimum, overMax, 1);
  assert.equal(overBack.currentPeriod, 1);
  assert.equal(overBack.semesters.length, 18);
});

test("movePeriod reorders columns while keeping currentPeriod fixed and never creates periods", () => {
  const base: Plan = {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 3,
    completed: ["DCC203", "DCC219"],
    past: [["DCC203"], ["DCC219"]],
    semesters: [["DCC221"], ["DCC206"], ["DCC207"]],
  };

  assert.equal(movePeriod(noMinimum, base, 2, 2), base);
  assert.throws(() => movePeriod(noMinimum, base, -1, 0), RangeError);
  assert.throws(() => movePeriod(noMinimum, base, 0, 5), RangeError);
  assert.throws(() => movePeriod(noMinimum, base, 1.5, 0), RangeError);

  // Within past: currentPeriod stays 3, unchecked failed subject stays unchecked
  const failedPast = setCompleted(noMinimum, base, "DCC203", false);
  const withinPast = movePeriod(noMinimum, failedPast, 0, 1);
  assert.deepEqual(withinPast.past, [["DCC219"], ["DCC203"]]);
  assert.equal(withinPast.currentPeriod, 3);
  assert.deepEqual(withinPast.completed, ["DCC219"]);

  // Within future: currentPeriod stays 3, completed unchanged
  const withinFuture = movePeriod(noMinimum, base, 4, 3);
  assert.deepEqual(withinFuture.semesters, [["DCC221"], ["DCC207"], ["DCC206"]]);
  assert.equal(withinFuture.currentPeriod, 3);
  assert.deepEqual(withinFuture.completed, ["DCC203", "DCC219"]);

  // Future to past (4 -> 0): currentPeriod stays 3; DCC207 enters past, DCC219 leaves past
  const futureToStart = movePeriod(noMinimum, base, 4, 0);
  assert.deepEqual(futureToStart.past, [["DCC207"], ["DCC203"]]);
  assert.deepEqual(futureToStart.semesters, [["DCC219"], ["DCC221"], ["DCC206"]]);
  assert.equal(futureToStart.currentPeriod, 3);
  assert.ok(futureToStart.completed.includes("DCC207"));
  assert.ok(futureToStart.completed.includes("DCC203"));
  assert.ok(!futureToStart.completed.includes("DCC219"));

  // Past to future (0 -> 4): currentPeriod stays 3; DCC203 leaves past, DCC221 enters past
  const pastToEnd = movePeriod(noMinimum, base, 0, 4);
  assert.deepEqual(pastToEnd.past, [["DCC219"], ["DCC221"]]);
  assert.deepEqual(pastToEnd.semesters, [["DCC206"], ["DCC207"], ["DCC203"]]);
  assert.equal(pastToEnd.currentPeriod, 3);
  assert.ok(pastToEnd.completed.includes("DCC221"));
  assert.ok(!pastToEnd.completed.includes("DCC203"));

  // At course maxSemesters (bcc = 17), reordering never creates a new period
  const atLimit: Plan = {
    ...base,
    currentPeriod: 17,
    past: Array.from({ length: 16 }, () => []),
    semesters: [["DCC221"]],
  };
  const reorderedAtLimit = movePeriod(noMinimum, atLimit, 16, 15);
  assert.equal(reorderedAtLimit.currentPeriod, 17);
  assert.equal(reorderedAtLimit.past!.length + reorderedAtLimit.semesters.length, 17);
  assert.deepEqual(reorderedAtLimit.past![15], ["DCC221"]);
  assert.deepEqual(reorderedAtLimit.semesters, [[]]);
});

test("random sequences of plan edits preserve invariants", () => {
  let seed = 42;
  const rand = (max: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % max;
  };

  let plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  const initialCount = [...plan.past!.flat(), ...plan.semesters.flat()].length;

  for (let i = 0; i < 80; i++) {
    const total = plan.past!.length + plan.semesters.length;
    const action = rand(4);
    if (action === 0) {
      plan = setCurrentPeriod(catalog, plan, rand(total) + 1);
    } else if (action === 1 && total > 1) {
      plan = movePeriod(catalog, plan, rand(total), rand(total));
    } else if (action === 2) {
      plan = addNextPeriod(catalog, plan);
    } else if (action === 3) {
      const from = rand(total);
      const col = from < plan.past!.length ? plan.past![from] : plan.semesters[from - plan.past!.length];
      if (col.length > 0) {
        const code = col[rand(col.length)];
        plan = placeSubject(catalog, plan, code, rand(total));
      }
    }
    assert.equal(plan.currentPeriod, plan.past!.length + 1);
    assert.ok(plan.semesters.length >= 1);
    const count = [...plan.past!.flat(), ...plan.semesters.flat()].length;
    assert.equal(count, initialCount);
  }
});

test("movePeriod keeps topic subjects completed when another past copy remains", () => {
  const withTopics: Plan = {
    schema: 1,
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: [],
    currentPeriod: 3,
    completed: ["DCC030"],
    past: [["DCC030"], ["DCC030"]],
    semesters: [["DCC221"], ["DCC206"]],
  };

  // Move one past copy to future: DCC221 enters past, DCC030 stays completed because column 0 still has it
  const oneToFuture = movePeriod(catalog, withTopics, 1, 3);
  assert.equal(oneToFuture.currentPeriod, 3);
  assert.ok(oneToFuture.completed.includes("DCC030"));
  assert.ok(oneToFuture.completed.includes("DCC221"));
  assert.equal(isDone(oneToFuture, "DCC030", 0), true);
  assert.equal(isDone(oneToFuture, "DCC030", 3), false);

  // Move the last remaining past copy to future: DCC206 enters past, DCC030 is no longer completed
  const allToFuture = movePeriod(catalog, oneToFuture, 0, 3);
  assert.equal(allToFuture.currentPeriod, 3);
  assert.ok(!allToFuture.completed.includes("DCC030"));
  assert.ok(allToFuture.completed.includes("DCC206"));
  assert.equal(isDone(allToFuture, "DCC030", 2), false);
});

test("random sequences of movePeriod, addNextPeriod, removePeriod and undo preserve invariants", () => {
  let seed = 42;
  const rand = (max: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % max;
  };

  let plan = startPlan(catalog, bccSetup(4), regularPast(catalog, bccSetup(4)));
  const history: Plan[] = [];
  const allCodes = (p: Plan) => [...(p.past ?? []).flat(), ...p.semesters.flat()].sort();

  for (let step = 0; step < 300; step++) {
    const total = (plan.past?.length ?? 0) + plan.semesters.length;
    const action = rand(10);
    if (action < 6) {
      // movePeriod must never lose or duplicate any subject
      const from = rand(total);
      const to = rand(total);
      const beforeCodes = allCodes(plan);
      history.push(plan);
      plan = movePeriod(catalog, plan, from, to);
      assert.deepEqual(allCodes(plan), beforeCodes);
    } else if (action < 8) {
      history.push(plan);
      plan = addNextPeriod(catalog, plan);
    } else if (action === 8) {
      history.push(plan);
      plan = removePeriod(catalog, plan, rand(total));
    } else if (history.length > 0) {
      plan = history.pop()!;
    }

    assert.equal(plan.currentPeriod, (plan.past?.length ?? 0) + 1);
    assert.ok(plan.semesters.length >= 1);
    // No duplicate entries in completed
    assert.equal(new Set(plan.completed).size, plan.completed.length);
  }
});

const columnsOf = (plan: Plan) => [...(plan.past ?? []), ...plan.semesters];
const bccAt = (period: number) => startPlan(catalog, bccSetup(period), regularPast(catalog, bccSetup(period)));
const coreSetup = (currentPeriod: number): Setup => ({
  course: "computacao", version: "2024", pathway: "01", profiles: [], currentPeriod,
});

test("startPlan and createPlan show every period up to the minimum of the curriculum", () => {
  const started = bccAt(4);
  assert.equal(columnsOf(started).length, 10);
  assert.equal(started.semesters.length, 7);

  const created = createPlan(catalog, bccSetup(4));
  assert.equal(created.semesters.length, 7);
  assert.equal(columnsOf(withPast(catalog, created)).length, 10);

  // Already past the minimum: nothing is added.
  assert.equal(columnsOf(startPlan(catalog, bccSetup(12), regularPast(catalog, bccSetup(12)))).length, 12);
});

test("every curriculum fills up to its own minimum, and the computing core has none", () => {
  for (const course of catalog.courses) {
    for (const version of course.versions) {
      const setup: Setup = {
        course: course.id, version: version.id, pathway: version.pathways[0].id, profiles: [], currentPeriod: 1,
      };
      const plan = startPlan(catalog, setup, []);
      if (version.minSemesters === null) {
        assert.equal(course.id, "computacao");
        assert.ok(plan.semesters.at(-1)!.length > 0);
      } else {
        assert.ok(plan.semesters.length >= version.minSemesters, `${course.id} ${version.id}`);
      }
    }
  }
});

test("a saved plan below the minimum is completed with empty columns and loses nothing", () => {
  const saved: Plan = deepFreeze({
    schema: 1, course: "bcc", version: "2024", pathway: "01", profiles: [], currentPeriod: 2,
    completed: ["DCC203"], past: [["DCC203"]], semesters: [["DCC204"], ["DCC205"]],
  });
  const full = withPast(catalog, saved);
  assert.deepEqual(full.semesters, [["DCC204"], ["DCC205"], [], [], [], [], [], [], []]);
  assert.deepEqual(full.past, saved.past);
  assert.deepEqual(full.completed, saved.completed);
  assert.equal(full.currentPeriod, 2);
  assert.equal(withPast(catalog, full), full);

  const { past: _, ...legacy } = saved;
  assert.equal(columnsOf(withPast(catalog, legacy)).length, 10);
});

test("changing the intended course fills up to the minimum of the new one and removes no column", () => {
  const core = startPlan(catalog, coreSetup(4), regularPast(catalog, coreSetup(4)));
  assert.ok(columnsOf(core).length < 10);
  const bcc = changeIntendedCourse(catalog, core, "bcc");
  assert.equal(columnsOf(bcc).length, 10);
  assert.equal(columnsOf(changeIntendedCourse(catalog, bcc, "computacao")).length, 10);
});

test("removePeriod only takes out periods after the minimum", () => {
  const plan = addNextPeriod(catalog, bccAt(4));
  for (let column = 0; column < 10; column++) {
    assert.equal(canRemovePeriod(catalog, plan, column), false);
    assert.equal(removePeriod(catalog, plan, column), plan);
  }
  assert.equal(canRemovePeriod(catalog, plan, 10), true);
  assert.equal(removePeriod(catalog, plan, 10).semesters.length, 7);

  // A past period after the minimum takes one from the current period.
  const late = bccAt(13);
  assert.equal(removePeriod(catalog, late, 9), late);
  const without = removePeriod(catalog, late, 10);
  assert.equal(without.currentPeriod, 12);
  assert.equal(without.past!.length, 11);
});

test("the rule is about the position, not the period", () => {
  const plan = addNextPeriod(catalog, bccAt(4));
  const moved = movePeriod(catalog, plan, 4, 10);
  assert.deepEqual(columnsOf(moved)[10], columnsOf(plan)[4]);
  assert.equal(canRemovePeriod(catalog, moved, 10), true);
  assert.equal(canRemovePeriod(catalog, moved, 9), false);
});

test("without a minimum any period can be removed, but not the last one", () => {
  const core = startPlan(catalog, coreSetup(2), regularPast(catalog, coreSetup(2)));
  for (let column = 0; column < columnsOf(core).length; column++) {
    assert.equal(canRemovePeriod(catalog, core, column), true);
  }
  const single = startPlan(catalog, coreSetup(1), [], []);
  const only: Plan = { ...single, semesters: [["DCC203"]] };
  assert.equal(canRemovePeriod(catalog, only, 0), false);
  assert.equal(removePeriod(catalog, only, 0), only);

  // The only current period stays while there are past ones: the plan needs a current column.
  const lone: Plan = { ...core, semesters: [core.semesters[0]] };
  assert.equal(canRemovePeriod(catalog, lone, 1), false);
  assert.equal(canRemovePeriod(catalog, lone, 0), true);
});

test("emptyPeriod keeps the column, and what is still in a past period stays done", () => {
  const base: Plan = deepFreeze({
    ...bccAt(3),
    completed: ["DCC203", "DCC204", "DCC219"],
    past: [["DCC203", "DCC204"], ["DCC204"]],
    semesters: [["DCC219"], [], [], [], [], [], [], []],
  });
  const first = emptyPeriod(catalog, base, 0);
  assert.deepEqual(first.past, [[], ["DCC204"]]);
  assert.deepEqual(first.completed, ["DCC204", "DCC219"]);
  assert.equal(first.currentPeriod, 3);

  const current = emptyPeriod(catalog, base, 2);
  assert.deepEqual(current.semesters, [[], [], [], [], [], [], [], []]);
  assert.deepEqual(current.completed, ["DCC203", "DCC204"]);

  assert.equal(emptyPeriod(catalog, base, 3), base);
});
