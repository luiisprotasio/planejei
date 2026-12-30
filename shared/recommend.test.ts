import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { recommend } from "./recommend.ts";
import type { Catalog, Fit, Profile, Student } from "./types.ts";

const SOFTWARE: Profile = { id: "software", name: "Engenharia de Software" };
const DATA_AI: Profile = { id: "data-ai", name: "Dados e IA" };
const MATH: Profile = { id: "math", name: "Matemática" };
const PROFILES: Profile[] = [SOFTWARE, DATA_AI, MATH];

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

function makeFixture(): { catalog: Catalog; fit: Fit; student: Student } {
  const catalog: Catalog = {
    sources: { test: "https://example.test" },
    offerTerms: ["2024/1", "2024/2", "2025/1", "2025/2"],
    courses: [
      {
        id: "bcc",
        name: "Ciência da Computação",
        versions: [
          {
            id: "2024",
            current: true,
            totalHours: 3000,
            minSemesters: null,
            maxSemesters: 17,
            sources: ["test"],
            pathways: [
              {
                id: "01",
                name: "Padrão",
                groups: [
                  { id: "OB", name: "Obrigatórias", minHours: 120, maxHours: 120, kind: "list" },
                  { id: "OP", name: "Optativas", minHours: 120, maxHours: 240, kind: "list" },
                  { id: "G2", name: "Optativas Limitadas", minHours: 0, maxHours: 60, kind: "list" },
                ],
                subjects: {
                  REQ001: { group: "OB", period: 1, prerequisites: [] },
                  REQ002: { group: "OB", period: 2, prerequisites: ["REQ001"] },
                  REQ003: { group: "OB", period: 2, prerequisites: null },
                  DCC101: { group: "OP", period: null, prerequisites: [] },
                  DCC102: { group: "OP", period: null, prerequisites: ["DCC101"] },
                  DCC103: { group: "OP", period: null, prerequisites: null },
                  DCC104: { group: "OP", period: null, prerequisites: [] },
                  MAT101: { group: "OP", period: null, prerequisites: [] },
                  DCC105: { group: "OP", period: null, prerequisites: [] },
                  DCC106: { group: "OP", period: null, prerequisites: ["DCC105"] },
                  DCC107: { group: "OP", period: null, prerequisites: ["DCC105"] },
                  DCC108: { group: "G2", period: null, prerequisites: [] },
                  DCC109: { group: "G2", period: null, prerequisites: [] },
                  TOP001: { group: "OP", period: null, prerequisites: [] },
                  TOP002: { group: "OP", period: null, prerequisites: ["REQ001"] },
                  ACT001: { group: "OP", period: null, prerequisites: [] },
                },
              },
            ],
          },
        ],
      },
    ],
    subjects: {
      REQ001: {
        code: "REQ001",
        name: "Introdução",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2"],
      },
      REQ002: {
        code: "REQ002",
        name: "Algoritmos",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/2"],
      },
      REQ003: {
        code: "REQ003",
        name: "Teoria",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2025/1"],
      },
      DCC101: {
        code: "DCC101",
        name: "Mineração de Dados",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2025/1"],
      },
      DCC102: {
        code: "DCC102",
        name: "Aprendizado Avançado",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/2", "2025/2"],
      },
      DCC103: {
        code: "DCC103",
        name: "Sistemas Sem Pré",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
      DCC104: {
        code: "DCC104",
        name: "Inteligência Artificial",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2", "2025/1", "2025/2"],
      },
      MAT101: {
        code: "MAT101",
        name: "Cálculo Numérico",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
      DCC105: {
        code: "DCC105",
        name: "Otimização",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1"],
      },
      DCC106: {
        code: "DCC106",
        name: "Aplicações de Otimização I",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/2"],
      },
      DCC107: {
        code: "DCC107",
        name: "Aplicações de Otimização II",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2025/1"],
      },
      DCC108: {
        code: "DCC108",
        name: "Complementar A",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1"],
      },
      DCC109: {
        code: "DCC109",
        name: "Complementar B",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2025/1"],
      },
      TOP001: {
        code: "TOP001",
        name: "Tópicos Especiais",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: true,
        offers: ["2024/1", "2025/2"],
        topicTitles: {
          "2024/1": ["Tema Antigo de Dados"],
          "2025/2": ["Tema Recente A", "Tema Recente B"],
        },
      },
      TOP002: {
        code: "TOP002",
        name: "Tópicos Bloqueado",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: true,
        offers: ["2025/1"],
        topicTitles: {
          "2025/1": ["Tema Bloqueado"],
        },
      },
      ACT001: {
        code: "ACT001",
        name: "Estágio",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
    },
  };

  const fit: Fit = {
    subjects: {
      DCC101: { scores: { "data-ai": 10 }, reviewed: false },
      DCC102: { scores: { "data-ai": 9, math: 4 }, reviewed: false },
      DCC103: { scores: { "data-ai": 8 }, reviewed: false },
      DCC104: { scores: { "data-ai": 10, software: 3 }, reviewed: false },
      MAT101: { scores: { "data-ai": 8, math: 9 }, reviewed: false },
      DCC105: { scores: { "data-ai": 7, math: 7 }, reviewed: false },
      DCC106: { scores: { "data-ai": 7 }, reviewed: false },
      DCC107: { scores: { math: 8 }, reviewed: false },
      DCC108: { scores: { software: 9 }, reviewed: false },
      DCC109: { scores: { software: 8 }, reviewed: false },
      TOP001: { scores: {}, reviewed: false },
      TOP002: { scores: {}, reviewed: false },
      ACT001: null,
    },
    topics: {
      "Tema Antigo de Dados": { scores: { "data-ai": 10 }, reviewed: false },
      "Tema Recente A": { scores: { "data-ai": 7 }, reviewed: false },
      "Tema Recente B": { scores: { software: 8, "data-ai": 2 }, reviewed: false },
      "Tema Bloqueado": { scores: { "data-ai": 9 }, reviewed: false },
    },
  };

  const student: Student = {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["data-ai"],
    completed: [],
    planned: [],
  };

  return { catalog, fit, student };
}

function makeBandCatalog(codes: string[]): Catalog {
  const subjects: Catalog["subjects"] = {};
  const entries: Catalog["courses"][0]["versions"][0]["pathways"][0]["subjects"] = {};
  for (const code of codes) {
    entries[code] = { group: "OP", period: null, prerequisites: [] };
    subjects[code] = {
      code,
      name: code,
      hours: 60,
      hoursSource: "test",
      syllabus: null,
      isTopic: false,
      offers: ["2025/1"],
    };
  }
  return {
    sources: { test: "https://example.test" },
    offerTerms: ["2025/1"],
    courses: [
      {
        id: "bcc",
        name: "Ciência da Computação",
        versions: [
          {
            id: "2024",
            current: true,
            totalHours: 3000,
            minSemesters: null,
            maxSemesters: 17,
            sources: ["test"],
            pathways: [
              {
                id: "01",
                name: "Padrão",
                groups: [{ id: "OP", name: "Optativas", minHours: 0, maxHours: 600, kind: "list" }],
                subjects: entries,
              },
            ],
          },
        ],
      },
    ],
    subjects,
  };
}

test("validates course, version, pathway, and profiles", () => {
  const { catalog, fit, student } = makeFixture();
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, course: "unknown" }));
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, version: "1999" }));
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, pathway: "99" }));
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, profiles: ["unknown"] }));
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, profiles: [] }));
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, profiles: ["software", "data-ai", "math"] }));
  assert.throws(() => recommend(catalog, fit, PROFILES, { ...student, profiles: ["math", "math"] }));
});

test("single-area band boundaries (10, 9, 8, 7, 6, 4, 3, 0)", () => {
  const cases: Array<[string, number, "high" | "medium" | "low" | null]> = [
    ["S10", 10, "high"],
    ["S09", 9, "high"],
    ["S08", 8, "medium"],
    ["S07", 7, "medium"],
    ["S06", 6, "low"],
    ["S04", 4, "low"],
    ["S03", 3, null],
    ["S00", 0, null],
  ];
  const catalog = makeBandCatalog(cases.map(([code]) => code));
  const fit: Fit = {
    subjects: Object.fromEntries(
      cases.map(([code, score]) => [
        code,
        { scores: (score > 0 ? { "data-ai": score } : {}) as Record<string, number>, reviewed: false },
      ]),
    ),
    topics: {},
  };

  const result = recommend(catalog, fit, PROFILES, {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["data-ai"],
    completed: [],
    planned: [],
  });

  const levelByCode = new Map(result.available.map((item) => [item.code, item.level]));
  for (const [code, score, expected] of cases) {
    assert.equal(levelByCode.get(code) ?? null, expected, `score ${score} should be ${expected}`);
  }
  assert.equal(result.available.find((i) => i.code === "S10")?.matches.includes("data-ai"), true);
  assert.equal(result.available.find((i) => i.code === "S07")?.matches.includes("data-ai"), true);
  assert.equal(result.available.find((i) => i.code === "S06")?.matches.length, 0);
});

test("two-area band boundaries (sums 16, 17, 11, 12 and single high)", () => {
  const cases: Array<[string, number, number, "high" | "medium" | "low" | null]> = [
    ["P90", 9, 0, "high"],
    ["P89", 8, 9, "high"], // sum 17
    ["P88", 8, 8, "medium"], // sum 16
    ["P66", 6, 6, "medium"], // sum 12
    ["P65", 6, 5, "low"], // sum 11
    ["P70", 7, 0, "medium"],
    ["P40", 4, 0, "low"],
    ["P33", 3, 3, null],
  ];
  const catalog = makeBandCatalog(cases.map(([code]) => code));
  const fit: Fit = {
    subjects: Object.fromEntries(
      cases.map(([code, a, b]) => [
        code,
        {
          scores: {
            ...(a > 0 ? { "data-ai": a } : {}),
            ...(b > 0 ? { math: b } : {}),
          } as Record<string, number>,
          reviewed: false,
        },
      ]),
    ),
    topics: {},
  };

  const result = recommend(catalog, fit, PROFILES, {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["data-ai", "math"],
    completed: [],
    planned: [],
  });

  const levelByCode = new Map(result.available.map((item) => [item.code, item.level]));
  for (const [code, a, b, expected] of cases) {
    assert.equal(levelByCode.get(code) ?? null, expected, `(${a},${b}) should be ${expected}`);
  }
});

test("single area sum never promotes a band", () => {
  const catalog = makeBandCatalog(["A8", "A6"]);
  const fit: Fit = {
    subjects: {
      A8: { scores: { "data-ai": 8, software: 8, math: 8 }, reviewed: false },
      A6: { scores: { "data-ai": 6, software: 6, math: 6 }, reviewed: false },
    },
    topics: {},
  };

  const result = recommend(catalog, fit, PROFILES, {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["data-ai"],
    completed: [],
    planned: [],
  });

  assert.equal(result.available.find((i) => i.code === "A8")?.level, "medium");
  assert.equal(result.available.find((i) => i.code === "A6")?.level, "low");
});

test("two-area result is independent of profile selection order", () => {
  const { catalog, fit, student } = makeFixture();
  const ab = recommend(catalog, fit, PROFILES, {
    ...student,
    profiles: ["data-ai", "math"],
  });
  const ba = recommend(catalog, fit, PROFILES, {
    ...student,
    profiles: ["math", "data-ai"],
  });
  assert.deepEqual(ab, ba);
});

test("orders by groupFull, band, DCC offer presence, max + half other, unlocks, offer rate, code", () => {
  const catalog = makeBandCatalog(["DCC10", "MAT20", "DCC30", "DCC40", "DCC50", "DCC60"]);
  catalog.offerTerms = ["2024/1", "2024/2", "2025/1", "2025/2"];
  catalog.subjects.DCC10!.offers = []; // DCC with no offer -> end of high band
  catalog.subjects.MAT20!.offers = []; // non-DCC with no offer -> does NOT lose position
  catalog.subjects.DCC30!.offers = ["2024/1"]; // rate 0.25
  catalog.subjects.DCC40!.offers = ["2024/1", "2024/2"]; // rate 0.5
  catalog.subjects.DCC50!.offers = ["2024/1"]; // same score as DCC40, unlocks DCC60
  catalog.subjects.DCC60!.offers = ["2024/1", "2024/2", "2025/1"];
  catalog.courses[0]!.versions[0]!.pathways[0]!.subjects.DCC60!.prerequisites = ["DCC50"];

  const fit: Fit = {
    subjects: {
      DCC10: { scores: { "data-ai": 10, math: 10 }, reviewed: false }, // no DCC offer -> end of high
      MAT20: { scores: { "data-ai": 9, math: 8 }, reviewed: false }, // 9 + 4 = 13
      DCC30: { scores: { "data-ai": 9, math: 4 }, reviewed: false }, // 9 + 2 = 11
      DCC40: { scores: { "data-ai": 9, math: 2 }, reviewed: false }, // 9 + 1 = 10, unlocks 0, rate 0.5
      DCC50: { scores: { "data-ai": 9, math: 2 }, reviewed: false }, // 9 + 1 = 10, unlocks 1
      DCC60: { scores: { "data-ai": 8 }, reviewed: false }, // blocked medium
    },
    topics: {},
  };

  const result = recommend(catalog, fit, PROFILES, {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["data-ai", "math"],
    completed: [],
    planned: [],
  });

  assert.deepEqual(
    result.available.map((item) => item.code),
    ["MAT20", "DCC30", "DCC50", "DCC40", "DCC10"],
  );
  assert.deepEqual(result.blocked.map((item) => item.code), ["DCC60"]);

  const dcc10 = result.available.find((i) => i.code === "DCC10")!;
  assert.ok(dcc10.warnings.includes("Não apareceu nas ofertas do DCC de 2024/1 a 2025/2."));
  const mat20 = result.available.find((i) => i.code === "MAT20")!;
  assert.ok(mat20.warnings.includes("Sem histórico de oferta."));
});

test("separates topics from available and blocked and uses only the latest term", () => {
  const { catalog, fit, student } = makeFixture();
  const result = recommend(catalog, fit, PROFILES, {
    ...student,
    profiles: ["data-ai"],
  });

  assert.ok(!result.available.some((item) => item.code.startsWith("TOP")));
  assert.ok(!result.blocked.some((item) => item.code.startsWith("TOP")));

  const top1 = result.topics.find((item) => item.code === "TOP001")!;
  assert.ok(top1);
  // Old term 2024/1 had score 10, latest term 2025/2 has score 7 for data-ai.
  assert.equal(top1.scores["data-ai"], 7);
  assert.equal(top1.level, "medium");
  assert.equal(top1.topicTerm, "2025/2");
  assert.deepEqual(top1.topics, ["Tema Recente A"]);

  const top2 = result.topics.find((item) => item.code === "TOP002")!;
  assert.ok(top2);
  assert.deepEqual(top2.missing, ["REQ001"]);
  assert.equal(top2.level, "high");
  assert.equal(top2.topicTerm, "2025/1");

  // TOP002 is high, TOP001 is medium -> TOP002 comes first in topics.
  assert.deepEqual(result.topics.map((item) => item.code), ["TOP002", "TOP001"]);
});

test("with two areas, the score of a topic subject comes from one theme only", () => {
  const { catalog, fit, student } = makeFixture();
  const result = recommend(catalog, fit, PROFILES, {
    ...student,
    profiles: ["data-ai", "software"],
  });

  // "Tema Recente A" is 7 in data-ai; "Tema Recente B" is 2 there and 8 in software.
  const top1 = result.topics.find((item) => item.code === "TOP001")!;
  assert.deepEqual(top1.scores, { "data-ai": 2, software: 8 });
  assert.deepEqual(top1.topics, ["Tema Recente A", "Tema Recente B"]);
});

test("topics remain candidates even when already completed", () => {
  const { catalog, fit, student } = makeFixture();
  const result = recommend(catalog, fit, PROFILES, {
    ...student,
    completed: ["TOP001", "DCC101"],
  });

  assert.ok(!result.available.some((item) => item.code === "DCC101"));
  assert.ok(result.topics.some((item) => item.code === "TOP001"));
});

test("reasons show the score for each chosen area and unlocks", () => {
  const { catalog, fit, student } = makeFixture();
  const result = recommend(catalog, fit, PROFILES, {
    ...student,
    profiles: ["data-ai", "math"],
  });

  const dcc104 = result.available.find((i) => i.code === "DCC104")!;
  assert.deepEqual(dcc104.scores, { "data-ai": 10, math: 0 });
  assert.ok(dcc104.reasons.includes("Nota 10 em Dados e IA."));
  assert.ok(!dcc104.reasons.some((r) => r.includes("Nota 0")));

  const dcc105 = result.available.find((i) => i.code === "DCC105")!;
  assert.deepEqual(dcc105.unlocks, ["DCC106", "DCC107"]);
  assert.ok(dcc105.reasons.some((r) => r.includes("Destrava 2 matérias sugeridas")));
});

test("groupFull moves subject to end with warning and null fit entries are excluded", () => {
  const { catalog, fit, student } = makeFixture();
  const result = recommend(catalog, fit, PROFILES, {
    ...student,
    profiles: ["software"],
    completed: ["DCC108"], // fills G2 (maxHours: 60)
  });

  assert.ok(!result.available.some((i) => i.code === "ACT001"));
  const dcc109 = result.available.find((i) => i.code === "DCC109")!;
  assert.equal(dcc109.groupFull, true);
  assert.equal(result.available.at(-1)?.code, "DCC109");
  assert.ok(dcc109.warnings.includes("A carga máxima deste grupo já foi atingida."));
});

test("unknown prerequisite and unknown hours warnings are kept and inputs are not mutated", () => {
  const { catalog, fit, student } = makeFixture();
  catalog.subjects.DCC103!.hours = null;
  deepFreeze(catalog);
  deepFreeze(fit);
  deepFreeze(PROFILES);
  deepFreeze(student);

  const result = recommend(catalog, fit, PROFILES, {
    ...student,
    completed: ["MISSING_CODE"],
  });

  assert.deepEqual(result.unknownCodes, ["MISSING_CODE"]);
  const dcc103 = result.available.find((i) => i.code === "DCC103")!;
  assert.ok(dcc103.warnings.includes("Pré-requisito não publicado; confira com o colegiado."));
  assert.ok(dcc103.warnings.includes("Carga horária não publicada; confira com o colegiado."));
});

test("required list ignores profile and lists missing prerequisites", () => {
  const { catalog, fit, student } = makeFixture();
  const r1 = recommend(catalog, fit, PROFILES, { ...student, profiles: ["data-ai"] });
  const r2 = recommend(catalog, fit, PROFILES, { ...student, profiles: ["software"] });
  assert.deepEqual(r1.required, r2.required);
  assert.deepEqual(r1.required.map((r) => r.code), ["REQ001", "REQ002", "REQ003"]);
  assert.deepEqual(r1.required.find((r) => r.code === "REQ002")?.missing, ["REQ001"]);
});

test("real catalog: BCC data-ai highlights Mineração de Dados and IA with no topics in main lists", () => {
  const catalog = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8")) as Catalog;
  const fit = JSON.parse(readFileSync(new URL("../data/fit.json", import.meta.url), "utf8")) as Fit;
  const profiles = JSON.parse(readFileSync(new URL("../data/profiles.json", import.meta.url), "utf8")) as Profile[];
  const bccVersion = catalog.courses.find((c) => c.id === "bcc")!.versions.find((v) => v.current)!;
  const pathway = bccVersion.pathways[0]!;
  const completed = Object.entries(pathway.subjects)
    .filter(([, entry]) => entry.period !== null && entry.period <= 5)
    .map(([code]) => code);

  const result = recommend(catalog, fit, profiles, {
    course: "bcc",
    version: bccVersion.id,
    pathway: pathway.id,
    profiles: ["data-ai"],
    completed,
    planned: [],
  });

  const mineracao = result.available.find((item) => item.code === "DCC057");
  const ia = result.available.find((item) => item.code === "DCC028");
  assert.equal(mineracao?.level, "high");
  assert.equal(ia?.level, "high");
  assert.ok(result.available.every((item) => !catalog.subjects[item.code]?.isTopic));
  assert.ok(result.blocked.every((item) => !catalog.subjects[item.code]?.isTopic));
  assert.ok(result.topics.every((item) => catalog.subjects[item.code]?.isTopic));
});
