import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addSemester,
  addSubject,
  changeIntendedCourse,
  checkPlan,
  createPlan,
  removeLastSemester,
  removeSubject,
  semesterHours,
  semesterLimit,
  studentAt,
  toggleCompleted,
} from "./plan.ts";
import type { Catalog, Plan, Setup } from "./types.ts";

const catalog = JSON.parse(
  readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"),
) as Catalog;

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
  assert.deepEqual(plan.semesters, [[]]);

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
  assert.deepEqual(plan.semesters, [[]]);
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

test("addSemester stops at the course limit and continues when limit is null", () => {
  let bsiPlan = createPlan(catalog, bsiSetup(4));
  for (let i = 0; i < 20; i++) {
    bsiPlan = addSemester(catalog, bsiPlan);
  }
  assert.equal(bsiPlan.semesters.length, 12);
  assert.equal(addSemester(catalog, bsiPlan), bsiPlan);

  let bccPlan = createPlan(catalog, bccSetup(4));
  for (let i = 0; i < 20; i++) {
    bccPlan = addSemester(catalog, bccPlan);
  }
  assert.equal(bccPlan.semesters.length, 14);
  assert.equal(addSemester(catalog, bccPlan), bccPlan);

  const customCatalog = catalogWithNullMaxSemesters();
  let customPlan = createPlan(customCatalog, {
    course: "novo",
    version: "2027",
    pathway: "01",
    profiles: [],
    currentPeriod: 1,
  });
  for (let i = 0; i < 25; i++) {
    customPlan = addSemester(customCatalog, customPlan);
  }
  assert.equal(customPlan.semesters.length, 26);
});

test("removeLastSemester removes trailing semesters but keeps at least one", () => {
  let plan = createPlan(catalog, bccSetup(1));
  assert.equal(removeLastSemester(plan), plan);

  plan = addSemester(catalog, plan);
  plan = addSubject(catalog, plan, "DCC203", 1);
  const shrunk = removeLastSemester(plan);
  assert.deepEqual(shrunk.semesters, [[]]);
  assert.equal(removeLastSemester(shrunk), shrunk);
});

test("addSubject moves regular subjects across semesters, allows repeating isTopic, and removes non-topic from completed", () => {
  let plan = createPlan(catalog, bccSetup(4));
  plan = addSemester(catalog, plan);

  // Regular subject moves when added to another semester
  plan = addSubject(catalog, plan, "DCC206", 0);
  assert.deepEqual(plan.semesters, [["DCC206"], []]);

  // Adding same regular subject to same semester does not duplicate
  const same = addSubject(catalog, plan, "DCC206", 0);
  assert.deepEqual(same.semesters, [["DCC206"], []]);

  plan = addSubject(catalog, plan, "DCC206", 1);
  assert.deepEqual(plan.semesters, [[], ["DCC206"]]);

  // Adding a regular subject currently in completed moves it out of completed
  assert.ok(plan.completed.includes("DCC221"));
  plan = addSubject(catalog, plan, "DCC221", 0);
  assert.ok(!plan.completed.includes("DCC221"));
  assert.deepEqual(plan.semesters, [["DCC221"], ["DCC206"]]);

  // Topic subject (isTopic: true) can repeat across semesters and in the same semester
  assert.equal(catalog.subjects.DCC030.isTopic, true);
  plan = addSubject(catalog, plan, "DCC030", 0);
  plan = addSubject(catalog, plan, "DCC030", 1);
  plan = addSubject(catalog, plan, "DCC030", 1);
  assert.deepEqual(plan.semesters, [
    ["DCC221", "DCC030"],
    ["DCC206", "DCC030", "DCC030"],
  ]);

  // removeSubject removes only one occurrence in that semester
  plan = removeSubject(plan, "DCC030", 1);
  assert.deepEqual(plan.semesters, [
    ["DCC221", "DCC030"],
    ["DCC206", "DCC030"],
  ]);

  // Topic subject already in completed stays in completed when planned again
  plan = toggleCompleted(plan, "DCC030");
  assert.ok(plan.completed.includes("DCC030"));
  plan = addSubject(catalog, plan, "DCC030", 0);
  assert.ok(plan.completed.includes("DCC030"));
  assert.deepEqual(plan.semesters, [["DCC221", "DCC030"], ["DCC206"]]);

  assert.throws(() => addSubject(catalog, plan, "DCC203", -1), /semester/);
  assert.throws(() => addSubject(catalog, plan, "DCC203", 2), /semester/);
  assert.throws(() => removeSubject(plan, "DCC203", 2), /semester/);
});

test("toggleCompleted marks a subject completed and removes it from planned semesters", () => {
  let plan = createPlan(catalog, bccSetup(1));
  plan = addSemester(catalog, plan);
  plan = addSubject(catalog, plan, "DCC203", 0);
  plan = addSubject(catalog, plan, "DCC030", 0);
  plan = addSubject(catalog, plan, "DCC030", 1);

  plan = toggleCompleted(plan, "DCC203");
  assert.ok(plan.completed.includes("DCC203"));
  assert.deepEqual(plan.semesters, [["DCC030"], ["DCC030"]]);

  // Toggling again unmarks completed without re-adding to semesters
  plan = toggleCompleted(plan, "DCC203");
  assert.ok(!plan.completed.includes("DCC203"));
  assert.deepEqual(plan.semesters, [["DCC030"], ["DCC030"]]);

  // Marking a topic subject completed also removes planned instances
  plan = toggleCompleted(plan, "DCC030");
  assert.ok(plan.completed.includes("DCC030"));
  assert.deepEqual(plan.semesters, [[], []]);
});

test("checkPlan enforces prerequisite order: same semester fails, earlier semester passes, removing it fails again", () => {
  // 3rd period of bcc/2024/01 has periods 1-2 completed (including DCC219, prerequisite of DCC221)
  let plan = createPlan(catalog, bccSetup(3));
  plan = addSemester(catalog, plan);

  // DCC206 with DCC221 in the SAME semester: missing DCC221
  let sameSem = addSubject(catalog, plan, "DCC221", 0);
  sameSem = addSubject(catalog, sameSem, "DCC206", 0);
  assert.deepEqual(checkPlan(catalog, sameSem), [
    {
      code: "DCC206",
      semester: 0,
      kind: "missing_prerequisite",
      missing: ["DCC221"],
    },
  ]);

  // DCC221 in semester 0 and DCC206 in semester 1: satisfied
  const priorSem = addSubject(catalog, sameSem, "DCC206", 1);
  assert.deepEqual(checkPlan(catalog, priorSem), []);

  // Removing DCC221 from semester 0 causes DCC206 in semester 1 to warn again
  const afterRemove = removeSubject(priorSem, "DCC221", 0);
  assert.deepEqual(checkPlan(catalog, afterRemove), [
    {
      code: "DCC206",
      semester: 1,
      kind: "missing_prerequisite",
      missing: ["DCC221"],
    },
  ]);

  // Prerequisite in a LATER semester does not satisfy an earlier semester
  let reversed = addSubject(catalog, plan, "DCC206", 0);
  reversed = addSubject(catalog, reversed, "DCC221", 1);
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

  let plan = createPlan(catalog, bccSetup(1));
  plan = toggleCompleted(plan, firstPrereq);
  plan = addSubject(catalog, plan, multiCode, 0);
  plan = addSubject(catalog, plan, "DCC030", 0);
  plan = addSubject(catalog, plan, "DCC030", 0);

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
  assert.equal(addSemester(catalog, stalePlan).semesters.length, 2);
  assert.deepEqual(checkPlan(catalog, stalePlan), [
    { code: "DCC206", semester: 0, kind: "unknown_prerequisite", missing: [] },
    { code: "ZZZ999", semester: 0, kind: "unknown_subject", missing: [] },
  ]);
});

test("checkPlan distinguishes empty prerequisites, null prerequisites, outside-pathway subjects, and unknown codes", () => {
  let plan = createPlan(catalog, bccSetup(1));

  // DCC203 has prerequisites: [] -> no issue
  plan = addSubject(catalog, plan, "DCC203", 0);
  assert.deepEqual(checkPlan(catalog, plan), []);

  // DCC072 in bcc/2024/01 has prerequisites: null (even though prerequisitesHint exists) -> unknown_prerequisite
  plan = addSubject(catalog, plan, "DCC072", 0);
  // CAD011 is in catalog.subjects but outside bcc/2024/01 pathway -> unknown_prerequisite
  plan = addSubject(catalog, plan, "CAD011", 0);
  // ZZZ999 is not in catalog.subjects -> unknown_subject
  plan = addSubject(catalog, plan, "ZZZ999", 0);
  // Prototype key must not match Object.prototype
  plan = addSubject(catalog, plan, "toString", 0);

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
  let plan = createPlan(catalog, bccSetup(1, ["software"]));
  plan = addSemester(catalog, plan);
  plan = addSemester(catalog, plan);
  plan = toggleCompleted(plan, "DCC203");
  plan = addSubject(catalog, plan, "DCC219", 0);
  plan = addSubject(catalog, plan, "DCC221", 1);
  plan = addSubject(catalog, plan, "DCC206", 2);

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
  assert.throws(() => studentAt(plan, 3), /semester/);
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
  addSemester(catalog, base);
  removeLastSemester(base);
  addSubject(catalog, base, "DCC206", 0);
  addSubject(catalog, base, "DCC030", 1);
  addSubject(catalog, base, "DCC203", 0);
  removeSubject(base, "DCC221", 0);
  toggleCompleted(base, "DCC221");
  toggleCompleted(base, "DCC203");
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

test("changeIntendedCourse round-trips across computacao, bcc and bsi keeping exclusive subjects and extra semesters", () => {
  let original = createPlan(catalog, {
    course: "computacao",
    version: "2024",
    pathway: "01",
    entry: "computacao",
    profiles: ["software", "data-ai"],
    currentPeriod: 2,
  });
  // 16 semesters total: exceeds bsi limit (15 - 2 + 1 = 14) and even bsi maxSemesters (15).
  for (let i = 0; i < 15; i++) {
    original = addSemester(catalog, original);
  }
  // Include a subject exclusive to bcc (MAT034) and one exclusive to bsi (TGI004).
  original = addSubject(catalog, original, "MAT034", 0);
  original = addSubject(catalog, original, "TGI004", 1);
  original = toggleCompleted(original, "CAD163");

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
  // Already above bsi semester limit: addSemester keeps all 16 semesters without adding another.
  assert.equal(addSemester(catalog, toBsi), toBsi);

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
