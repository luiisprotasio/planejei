import assert from "node:assert/strict";
import test from "node:test";
import { affinity, recommend } from "./recommend.ts";
import type { Areas, Catalog, Classification, Profile, Student } from "./types.ts";

const MATH: Profile = {
  id: "math",
  name: "Matemática",
  weights: {
    algebra_analysis: 3,
    statistics: 2,
    optimization: 2,
    theory: 2,
    physics: 1,
    data_ai: 1,
  },
};

const DATA_AI: Profile = {
  id: "data-ai",
  name: "Dados e IA",
  weights: {
    data_ai: 3,
    statistics: 2,
    optimization: 2,
    algebra_analysis: 1,
    software: 1,
    graphics_games: 1,
  },
};

const SOFTWARE: Profile = {
  id: "software",
  name: "Engenharia de Software",
  weights: {
    software: 3,
    hci: 2,
    systems_networks: 2,
    security: 1,
    management: 1,
    data_ai: 1,
    graphics_games: 1,
  },
};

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

function makeFixture(): { catalog: Catalog; areas: Areas; student: Student } {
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
            maxSemesters: 17,
            sources: ["test"],
            pathways: [
              {
                id: "01",
                name: "Padrão",
                groups: [
                  { id: "OB", name: "Obrigatórias", minHours: 120, maxHours: 120, kind: "list" },
                  { id: "OP", name: "Optativas", minHours: 120, maxHours: 180, kind: "list" },
                  { id: "G2", name: "Optativas Limitadas", minHours: 0, maxHours: 60, kind: "list" },
                ],
                subjects: {
                  REQ001: { group: "OB", period: 1, prerequisites: [] },
                  REQ002: { group: "OB", period: 2, prerequisites: ["REQ001"] },
                  REQ003: { group: "OB", period: 2, prerequisites: null },
                  AAA001: { group: "OP", period: null, prerequisites: [] },
                  OPT001: { group: "OP", period: null, prerequisites: ["AAA001"] },
                  OPT002: { group: "OP", period: null, prerequisites: null },
                  OPT003: { group: "OP", period: null, prerequisites: [] },
                  OPT004: { group: "OP", period: null, prerequisites: [] },
                  OPT005: { group: "OP", period: null, prerequisites: [] },
                  OPT006: { group: "OP", period: null, prerequisites: ["OPT003"] },
                  OPT007: { group: "OP", period: null, prerequisites: ["OPT003"] },
                  OPT008: { group: "OP", period: null, prerequisites: [] },
                  OPT009: { group: "G2", period: null, prerequisites: [] },
                  OPT010: { group: "G2", period: null, prerequisites: [] },
                  OPT011: { group: "G2", period: null, prerequisites: [] },
                  TOP001: { group: "OP", period: null, prerequisites: [] },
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
        name: "Algoritmos Base",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2", "2025/1", "2025/2"],
      },
      REQ002: {
        code: "REQ002",
        name: "Estruturas de Dados",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2", "2025/1", "2025/2"],
      },
      REQ003: {
        code: "REQ003",
        name: "Matemática Discreta",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
      AAA001: {
        code: "AAA001",
        name: "Fundamentos de Álgebra",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2025/1"],
      },
      OPT001: {
        code: "OPT001",
        name: "Álgebra Avançada",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/2", "2025/2"],
      },
      OPT002: {
        code: "OPT002",
        name: "Análise Real",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2", "2025/1", "2025/2"],
      },
      OPT003: {
        code: "OPT003",
        name: "Probabilidade I",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1"],
      },
      OPT004: {
        code: "OPT004",
        name: "Pesquisa Operacional",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
      OPT005: {
        code: "OPT005",
        name: "Física Computacional",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2", "2025/1"],
      },
      OPT006: {
        code: "OPT006",
        name: "Estatística Aplicada",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
      OPT007: {
        code: "OPT007",
        name: "Jogos Digitais",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2025/1"],
      },
      OPT008: {
        code: "OPT008",
        name: "Design de Interface",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2025/2"],
      },
      OPT009: {
        code: "OPT009",
        name: "Teoria dos Números",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2", "2025/1", "2025/2"],
      },
      OPT010: {
        code: "OPT010",
        name: "Seminário de Álgebra",
        hours: null,
        hoursSource: null,
        syllabus: null,
        isTopic: false,
        offers: ["2025/1"],
      },
      OPT011: {
        code: "OPT011",
        name: "Geometria Algébrica",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: ["2024/1", "2024/2"],
      },
      TOP001: {
        code: "TOP001",
        name: "Tópicos Especiais",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: true,
        offers: ["2024/1", "2025/1"],
        topicTitles: {
          "2024/1": ["Tema de Álgebra A", "Tema de Estatística", "Tema Sem Área"],
          "2025/1": ["Tema de Álgebra A", "Tema de Álgebra B", "Tema de ML"],
        },
      },
      ACT001: {
        code: "ACT001",
        name: "Estágio Supervisionado",
        hours: 60,
        hoursSource: "test",
        syllabus: null,
        isTopic: false,
        offers: [],
      },
    },
  };

  const areas: Areas = {
    subjects: {
      AAA001: { primary: "algebra_analysis", secondary: [], reviewed: false },
      OPT001: { primary: "algebra_analysis", secondary: [], reviewed: false },
      OPT002: { primary: "algebra_analysis", secondary: [], reviewed: false },
      OPT003: { primary: "statistics", secondary: [], reviewed: false },
      OPT004: { primary: "optimization", secondary: [], reviewed: false },
      OPT005: { primary: "physics", secondary: [], reviewed: false },
      OPT006: { primary: "statistics", secondary: [], reviewed: false },
      OPT007: { primary: "graphics_games", secondary: [], reviewed: false },
      OPT008: { primary: "hci", secondary: [], reviewed: false },
      OPT009: { primary: "algebra_analysis", secondary: [], reviewed: false },
      OPT010: { primary: "algebra_analysis", secondary: [], reviewed: false },
      OPT011: { primary: "algebra_analysis", secondary: [], reviewed: false },
      ACT001: null,
    },
    topics: {
      "Tema de Álgebra A": { primary: "algebra_analysis", secondary: [], reviewed: false },
      "Tema de Álgebra B": { primary: "algebra_analysis", secondary: [], reviewed: false },
      "Tema de Estatística": { primary: "statistics", secondary: [], reviewed: false },
      "Tema de ML": { primary: "data_ai", secondary: [], reviewed: false },
      "Tema Sem Área": null,
    },
  };

  const student: Student = {
    course: "bcc",
    version: "2024",
    pathway: "01",
    profiles: ["math"],
    completed: [],
    planned: [],
  };

  return { catalog, areas, student };
}

test("affinity computes levels for math profile", () => {
  const make = (primary: Classification["primary"], secondary: Classification["secondary"] = []): Classification => ({
    primary,
    secondary,
    reviewed: false,
  });

  assert.equal(affinity(make("algebra_analysis"), MATH), "high");
  assert.equal(affinity(make("statistics"), MATH), "medium");
  assert.equal(affinity(make("software", ["algebra_analysis"]), MATH), "medium");
  assert.equal(affinity(make("physics"), MATH), "low");
  assert.equal(affinity(make("software", ["statistics"]), MATH), "low");
  assert.equal(affinity(make("physics", ["algebra_analysis"]), MATH), "medium");
  assert.equal(affinity(make("software", ["hci"]), MATH), null);
  assert.equal(affinity(null, MATH), null);
});

test("validates course, version, pathway, and profiles with clear field errors", () => {
  const { catalog, areas, student } = makeFixture();

  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, course: "unknown" }),
    /course/i,
  );
  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, version: "1999" }),
    /version/i,
  );
  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, pathway: "99" }),
    /pathway/i,
  );
  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, profiles: ["unknown"] }),
    /profile/i,
  );
  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, profiles: [] }),
    /profiles/i,
  );
  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, profiles: ["software", "data-ai", "math"] }),
    /profiles/i,
  );
  assert.throws(
    () => recommend(catalog, areas, PROFILES, { ...student, profiles: ["math", "math"] }),
    /profiles/i,
  );
});

test("handles fulfilled, missing, and null prerequisites", () => {
  const { catalog, areas, student } = makeFixture();

  const before = recommend(catalog, areas, PROFILES, student);
  const opt001Blocked = before.blocked.find((item) => item.code === "OPT001");
  assert.ok(opt001Blocked);
  assert.deepEqual(opt001Blocked.missing, ["AAA001"]);
  assert.equal(before.available.some((item) => item.code === "OPT001"), false);

  const opt002Available = before.available.find((item) => item.code === "OPT002");
  assert.ok(opt002Available);
  assert.deepEqual(opt002Available.missing, []);
  assert.ok(
    opt002Available.warnings.includes("Pré-requisito não publicado; confira com o colegiado."),
  );

  const after = recommend(catalog, areas, PROFILES, {
    ...student,
    completed: ["AAA001"],
  });
  const opt001Available = after.available.find((item) => item.code === "OPT001");
  assert.ok(opt001Available);
  assert.deepEqual(opt001Available.missing, []);
  assert.equal(after.blocked.some((item) => item.code === "OPT001"), false);
});

test("planned subject does not appear again and does not satisfy prerequisites", () => {
  const { catalog, areas, student } = makeFixture();

  const result = recommend(catalog, areas, PROFILES, {
    ...student,
    planned: ["AAA001", "REQ001", "TOP001"],
  });

  assert.equal(result.available.some((item) => item.code === "AAA001"), false);
  assert.equal(result.blocked.some((item) => item.code === "AAA001"), false);
  assert.equal(result.available.some((item) => item.code === "TOP001"), false);
  assert.equal(result.required.some((item) => item.code === "REQ001"), false);

  const opt001 = result.blocked.find((item) => item.code === "OPT001");
  assert.ok(opt001);
  assert.deepEqual(opt001.missing, ["AAA001"]);

  const req002 = result.required.find((item) => item.code === "REQ002");
  assert.ok(req002);
  assert.deepEqual(req002.missing, ["REQ001"]);
});

test("required subjects stay in required ordered by period and are profile-independent", () => {
  const { catalog, areas, student } = makeFixture();

  const mathResult = recommend(catalog, areas, PROFILES, { ...student, profiles: ["math"] });
  const swResult = recommend(catalog, areas, PROFILES, { ...student, profiles: ["software"] });

  assert.deepEqual(mathResult.required, swResult.required);
  assert.deepEqual(mathResult.required, [
    { code: "REQ001", name: "Algoritmos Base", period: 1, missing: [] },
    { code: "REQ002", name: "Estruturas de Dados", period: 2, missing: ["REQ001"] },
    { code: "REQ003", name: "Matemática Discreta", period: 2, missing: [] },
  ]);

  const allSuggestions = [...mathResult.available, ...mathResult.blocked];
  assert.equal(allSuggestions.some((s) => s.code.startsWith("REQ")), false);
});

test("excludes subjects with zero affinity or null classification", () => {
  const { catalog, areas, student } = makeFixture();
  const result = recommend(catalog, areas, PROFILES, { ...student, profiles: ["math"] });
  const codes = new Set([...result.available, ...result.blocked].map((s) => s.code));

  assert.equal(codes.has("OPT007"), false);
  assert.equal(codes.has("OPT008"), false);
  assert.equal(codes.has("ACT001"), false);
});

test("two profiles take highest affinity, populate matches only for medium/high, and are order-invariant", () => {
  const { catalog, areas, student } = makeFixture();

  const ab = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["data-ai", "math"],
  });
  const ba = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["math", "data-ai"],
  });

  assert.deepEqual(ab, ba);

  const opt003 = ab.available.find((s) => s.code === "OPT003");
  assert.ok(opt003);
  assert.equal(opt003.level, "medium");
  assert.deepEqual(opt003.matches, ["data-ai", "math"]);
  assert.ok(opt003.reasons.includes("Serve para as duas áreas que você escolheu."));

  const aaa001 = ab.available.find((s) => s.code === "AAA001");
  assert.ok(aaa001);
  assert.equal(aaa001.level, "high");
  assert.deepEqual(aaa001.matches, ["math"]);
  assert.equal(aaa001.reasons.includes("Serve para as duas áreas que você escolheu."), false);

  const opt005 = ab.available.find((s) => s.code === "OPT005");
  assert.ok(opt005);
  assert.equal(opt005.level, "low");
  assert.deepEqual(opt005.matches, []);
  assert.ok(opt005.reasons.length > 0);
});

test("orders by groupFull, level, two-profile match, unlocks, offer rate (with median for null), and code", () => {
  const catalog: Catalog = {
    sources: { test: "https://example.test" },
    offerTerms: ["2024/1", "2024/2", "2025/1", "2025/2"],
    courses: [
      {
        id: "c",
        name: "Curso",
        versions: [
          {
            id: "1",
            current: true,
            totalHours: 1000,
            maxSemesters: 10,
            sources: ["test"],
            pathways: [
              {
                id: "p",
                name: "Padrão",
                groups: [
                  { id: "OP", name: "Optativas", minHours: 0, maxHours: 300, kind: "list" },
                  { id: "FULL", name: "Cheio", minHours: 0, maxHours: 60, kind: "list" },
                ],
                subjects: {
                  DONE_FULL: { group: "FULL", period: null, prerequisites: [] },
                  HIGH_FULL: { group: "FULL", period: null, prerequisites: [] },
                  HIGH_ONE: { group: "OP", period: null, prerequisites: [] },
                  HIGH_BOTH: { group: "OP", period: null, prerequisites: [] },
                  MED_BOTH_UNLOCKS: { group: "OP", period: null, prerequisites: [] },
                  MED_BOTH_RATE_HIGH: { group: "OP", period: null, prerequisites: [] },
                  MED_BOTH_NO_HIST: { group: "OP", period: null, prerequisites: [] },
                  MED_BOTH_RATE_LOW: { group: "OP", period: null, prerequisites: [] },
                  MED_BOTH_TIE_A: { group: "OP", period: null, prerequisites: [] },
                  MED_BOTH_TIE_B: { group: "OP", period: null, prerequisites: [] },
                  MED_ONE: { group: "OP", period: null, prerequisites: [] },
                  LOW_ONE: { group: "OP", period: null, prerequisites: [] },
                  UNLOCKED_MED: { group: "OP", period: null, prerequisites: ["MED_BOTH_UNLOCKS"] },
                  UNLOCKED_LOW: { group: "OP", period: null, prerequisites: ["MED_BOTH_RATE_HIGH"] },
                },
              },
            ],
          },
        ],
      },
    ],
    subjects: {
      DONE_FULL: { code: "DONE_FULL", name: "Concluída", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: [] },
      HIGH_FULL: { code: "HIGH_FULL", name: "Alta Cheia", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2", "2025/1", "2025/2"] },
      HIGH_ONE: { code: "HIGH_ONE", name: "Alta Um Perfil", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2", "2025/1", "2025/2"] },
      HIGH_BOTH: { code: "HIGH_BOTH", name: "Alta Dois Perfis", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1"] },
      MED_BOTH_UNLOCKS: { code: "MED_BOTH_UNLOCKS", name: "Média Destrava", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1"] },
      MED_BOTH_RATE_HIGH: { code: "MED_BOTH_RATE_HIGH", name: "Média Taxa Alta", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2", "2025/1"] },
      MED_BOTH_NO_HIST: { code: "MED_BOTH_NO_HIST", name: "Média Sem Histórico", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: [] },
      MED_BOTH_RATE_LOW: { code: "MED_BOTH_RATE_LOW", name: "Média Taxa Baixa", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1"] },
      MED_BOTH_TIE_A: { code: "MED_BOTH_TIE_A", name: "Empate A", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2"] },
      MED_BOTH_TIE_B: { code: "MED_BOTH_TIE_B", name: "Empate B", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2"] },
      MED_ONE: { code: "MED_ONE", name: "Média Um Perfil", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2", "2025/1", "2025/2"] },
      LOW_ONE: { code: "LOW_ONE", name: "Baixa", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2", "2025/1", "2025/2"] },
      UNLOCKED_MED: { code: "UNLOCKED_MED", name: "Destravada Média", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2"] },
      UNLOCKED_LOW: { code: "UNLOCKED_LOW", name: "Destravada Baixa", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2"] },
    },
  };

  const areas: Areas = {
    subjects: {
      DONE_FULL: { primary: "algebra_analysis", secondary: [], reviewed: false },
      HIGH_FULL: { primary: "algebra_analysis", secondary: ["data_ai"], reviewed: false },
      HIGH_ONE: { primary: "algebra_analysis", secondary: [], reviewed: false },
      HIGH_BOTH: { primary: "algebra_analysis", secondary: ["data_ai"], reviewed: false },
      MED_BOTH_UNLOCKS: { primary: "statistics", secondary: [], reviewed: false },
      MED_BOTH_RATE_HIGH: { primary: "statistics", secondary: [], reviewed: false },
      MED_BOTH_NO_HIST: { primary: "statistics", secondary: [], reviewed: false },
      MED_BOTH_RATE_LOW: { primary: "statistics", secondary: [], reviewed: false },
      MED_BOTH_TIE_A: { primary: "statistics", secondary: [], reviewed: false },
      MED_BOTH_TIE_B: { primary: "statistics", secondary: [], reviewed: false },
      MED_ONE: { primary: "theory", secondary: [], reviewed: false },
      LOW_ONE: { primary: "physics", secondary: [], reviewed: false },
      UNLOCKED_MED: { primary: "optimization", secondary: [], reviewed: false },
      UNLOCKED_LOW: { primary: "physics", secondary: [], reviewed: false },
    },
    topics: {},
  };

  const result = recommend(catalog, areas, PROFILES, {
    course: "c",
    version: "1",
    pathway: "p",
    profiles: ["data-ai", "math"],
    completed: ["DONE_FULL"],
    planned: [],
  });

  // Known candidate rates: 1, 1, 0.25, 0.25, 0.75, 0.25, 0.5, 0.5, 1, 1, 0.5, 0.5 -> median is 0.5.
  // So MED_BOTH_NO_HIST (effective 0.5) ranks after MED_BOTH_RATE_HIGH (0.75) and before MED_BOTH_RATE_LOW (0.25),
  // tying with MED_BOTH_TIE_A / B (0.5) and sorting by code (MED_BOTH_NO_HIST < MED_BOTH_TIE_A < MED_BOTH_TIE_B).
  assert.deepEqual(
    result.available.map((s) => s.code),
    [
      "HIGH_BOTH",
      "HIGH_ONE",
      "MED_BOTH_UNLOCKS",
      "MED_BOTH_RATE_HIGH",
      "MED_BOTH_NO_HIST",
      "MED_BOTH_TIE_A",
      "MED_BOTH_TIE_B",
      "MED_BOTH_RATE_LOW",
      "MED_ONE",
      "LOW_ONE",
      "HIGH_FULL",
    ],
  );

  const unlocksItem = result.available.find((s) => s.code === "MED_BOTH_UNLOCKS");
  assert.deepEqual(unlocksItem?.unlocks, ["UNLOCKED_MED"]);
  assert.ok(unlocksItem?.reasons.includes("Destrava 1 matéria com afinidade."));

  const rateHigh = result.available.find((s) => s.code === "MED_BOTH_RATE_HIGH");
  assert.deepEqual(rateHigh?.unlocks, []);

  const noHist = result.available.find((s) => s.code === "MED_BOTH_NO_HIST");
  assert.equal(noHist?.offer, null);
  assert.ok(noHist?.warnings.includes("Sem histórico de oferta."));

  const fullItem = result.available.find((s) => s.code === "HIGH_FULL");
  assert.equal(fullItem?.groupFull, true);
  assert.ok(fullItem?.warnings.includes("A carga máxima deste grupo já foi atingida."));
});

test("computes offer rate and odd/even/both pattern", () => {
  const { catalog, areas, student } = makeFixture();
  const result = recommend(catalog, areas, PROFILES, student);

  const odd = result.available.find((s) => s.code === "AAA001");
  assert.deepEqual(odd?.offer, { rate: 0.5, pattern: "odd" });

  const even = result.blocked.find((s) => s.code === "OPT001");
  assert.deepEqual(even?.offer, { rate: 0.5, pattern: "even" });

  const both = result.available.find((s) => s.code === "OPT002");
  assert.deepEqual(both?.offer, { rate: 1, pattern: "both" });

  const none = result.available.find((s) => s.code === "OPT004");
  assert.equal(none?.offer, null);
  assert.ok(none?.warnings.includes("Sem histórico de oferta."));
});

test("topic subject uses highest affinity themes, lists them deduplicated, and stays candidate after completion", () => {
  const { catalog, areas, student } = makeFixture();

  const result = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["math"],
    completed: ["TOP001"],
  });

  const topic = result.available.find((s) => s.code === "TOP001");
  assert.ok(topic);
  assert.equal(topic.level, "high");
  assert.deepEqual(topic.matches, ["math"]);
  assert.deepEqual(topic.topics, ["Tema de Álgebra A", "Tema de Álgebra B"]);

  const twoProfiles = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["data-ai", "math"],
    completed: ["TOP001"],
  });
  const topicBoth = twoProfiles.available.find((s) => s.code === "TOP001");
  assert.ok(topicBoth);
  assert.equal(topicBoth.level, "high");
  assert.deepEqual(topicBoth.matches, ["data-ai", "math"]);
  assert.deepEqual(topicBoth.topics, ["Tema de Álgebra A", "Tema de Álgebra B", "Tema de ML"]);
});

test("unknown hours do not sum into group total and generate warnings", () => {
  const { catalog, areas, student } = makeFixture();

  // OPT010 has hours: null and belongs to G2 (maxHours: 60).
  const completedNull = recommend(catalog, areas, PROFILES, {
    ...student,
    completed: ["OPT010"],
  });
  const opt009 = completedNull.available.find((s) => s.code === "OPT009");
  assert.ok(opt009);
  assert.equal(opt009.groupFull, false);
  assert.ok(
    opt009.warnings.some((w) => w.toLowerCase().includes("carga")),
    `expected unknown-hours warning on group sibling, got: ${JSON.stringify(opt009.warnings)}`,
  );

  // When OPT010 itself is a candidate, it has hours: null and a warning about unknown hours.
  const candidateNull = recommend(catalog, areas, PROFILES, student);
  const opt010 = candidateNull.available.find((s) => s.code === "OPT010");
  assert.ok(opt010);
  assert.equal(opt010.hours, null);
  assert.ok(
    opt010.warnings.some((w) => w.toLowerCase().includes("carga")),
    `expected unknown-hours warning on null-hours candidate, got: ${JSON.stringify(opt010.warnings)}`,
  );

  // Planned subject with known hours (60) fills G2 (maxHours: 60).
  const plannedFills = recommend(catalog, areas, PROFILES, {
    ...student,
    planned: ["OPT009"],
  });
  const opt011 = plannedFills.available.find((s) => s.code === "OPT011");
  assert.ok(opt011);
  assert.equal(opt011.groupFull, true);
});

test("unknown codes in history are ignored in calculations and returned in unknownCodes", () => {
  const { catalog, areas, student } = makeFixture();

  const result = recommend(catalog, areas, PROFILES, {
    ...student,
    completed: ["ZZZ999", "toString", "ZZZ999"],
    planned: ["YYY888"],
  });

  assert.deepEqual(result.unknownCodes, ["ZZZ999", "toString", "YYY888"]);
  assert.equal(result.blocked.some((s) => s.code === "OPT001"), true);
});

test("does not mutate any input arguments", () => {
  const { catalog, areas, student } = makeFixture();
  const frozenCatalog = deepFreeze(catalog);
  const frozenAreas = deepFreeze(areas);
  const frozenProfiles = deepFreeze(structuredClone(PROFILES));
  const frozenStudent = deepFreeze({
    ...student,
    profiles: ["math", "data-ai"],
    completed: ["REQ001", "ZZZ999"],
    planned: ["OPT009"],
  });

  const result = recommend(frozenCatalog, frozenAreas, frozenProfiles, frozenStudent);
  assert.ok(result.available.length > 0);
  assert.deepEqual(result.unknownCodes, ["ZZZ999"]);
});

test("reasons reflect applied rules including secondary areas and multiple unlocks", () => {
  const { catalog, areas, student } = makeFixture();
  areas.subjects.OPT008 = {
    primary: "hci",
    secondary: ["algebra_analysis"],
    reviewed: false,
  };
  catalog.courses[0].versions[0].pathways[0].subjects.OPT007 = {
    group: "OP",
    period: null,
    prerequisites: ["OPT003"],
  };
  areas.subjects.OPT007 = {
    primary: "optimization",
    secondary: [],
    reviewed: false,
  };

  const result = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["data-ai", "math"],
  });

  const opt008 = result.available.find((s) => s.code === "OPT008");
  assert.ok(opt008);
  assert.equal(opt008.level, "medium");
  assert.deepEqual(opt008.matches, ["math"]);
  assert.deepEqual(opt008.reasons, ["Combina com Matemática (álgebra e análise)."]);

  const opt003 = result.available.find((s) => s.code === "OPT003");
  assert.ok(opt003);
  assert.deepEqual(opt003.unlocks, ["OPT006", "OPT007"]);
  assert.deepEqual(opt003.reasons, [
    "Combina com Dados e IA e Matemática (estatística).",
    "Serve para as duas áreas que você escolheu.",
    "Destrava 2 matérias com afinidade.",
  ]);
});

test("handles odd-count median, all-null offers, empty topicTitles, and repeated topic hours", () => {
  const catalog: Catalog = {
    sources: { test: "https://example.test" },
    offerTerms: ["2024/1", "2024/2", "2025/1", "2025/2"],
    courses: [
      {
        id: "c",
        name: "Curso",
        versions: [
          {
            id: "1",
            current: true,
            totalHours: 1000,
            maxSemesters: 10,
            sources: ["test"],
            pathways: [
              {
                id: "p",
                name: "Padrão",
                groups: [{ id: "OP", name: "Optativas", minHours: 0, maxHours: 120, kind: "list" }],
                subjects: {
                  RATE_LOW: { group: "OP", period: null, prerequisites: [] },
                  RATE_MID: { group: "OP", period: null, prerequisites: [] },
                  RATE_HIGH: { group: "OP", period: null, prerequisites: [] },
                  RATE_NULL: { group: "OP", period: null, prerequisites: [] },
                  TOPIC_EMPTY: { group: "OP", period: null, prerequisites: [] },
                  TOPIC_REP: { group: "OP", period: null, prerequisites: [] },
                },
              },
            ],
          },
        ],
      },
    ],
    subjects: {
      RATE_LOW: { code: "RATE_LOW", name: "Baixa Oferta", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1"] },
      RATE_MID: { code: "RATE_MID", name: "Média Oferta", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2"] },
      RATE_HIGH: { code: "RATE_HIGH", name: "Alta Oferta", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: ["2024/1", "2024/2", "2025/1", "2025/2"] },
      RATE_NULL: { code: "RATE_NULL", name: "Sem Oferta", hours: 60, hoursSource: "t", syllabus: null, isTopic: false, offers: [] },
      TOPIC_EMPTY: { code: "TOPIC_EMPTY", name: "Tópicos Sem Tema", hours: 60, hoursSource: "t", syllabus: null, isTopic: true, offers: [] },
      TOPIC_REP: {
        code: "TOPIC_REP",
        name: "Tópicos Repetível",
        hours: 60,
        hoursSource: "t",
        syllabus: null,
        isTopic: true,
        offers: [],
        topicTitles: { "2025/1": ["Álgebra Aplicada"] },
      },
    },
  };

  const areas: Areas = {
    subjects: {
      RATE_LOW: { primary: "algebra_analysis", secondary: [], reviewed: false },
      RATE_MID: { primary: "algebra_analysis", secondary: [], reviewed: false },
      RATE_HIGH: { primary: "algebra_analysis", secondary: [], reviewed: false },
      RATE_NULL: { primary: "algebra_analysis", secondary: [], reviewed: false },
    },
    topics: {
      "Álgebra Aplicada": { primary: "algebra_analysis", secondary: [], reviewed: false },
    },
  };

  // Odd count of known rates: [0.25, 0.5, 1] -> median 0.5.
  // RATE_NULL and TOPIC_REP tie with RATE_MID at 0.5 and sort by code.
  // TOPIC_EMPTY has no topicTitles, so it is excluded.
  const oddMedian = recommend(catalog, areas, PROFILES, {
    course: "c",
    version: "1",
    pathway: "p",
    profiles: ["math"],
    completed: [],
    planned: [],
  });
  assert.deepEqual(
    oddMedian.available.map((s) => s.code),
    ["RATE_HIGH", "RATE_MID", "RATE_NULL", "TOPIC_REP", "RATE_LOW"],
  );

  // Completing TOPIC_REP twice fills OP (60 + 60 = 120 >= 120), while TOPIC_REP still stays a candidate.
  const repeatedTopic = recommend(catalog, areas, PROFILES, {
    course: "c",
    version: "1",
    pathway: "p",
    profiles: ["math"],
    completed: ["TOPIC_REP", "TOPIC_REP"],
    planned: [],
  });
  assert.equal(repeatedTopic.available.every((s) => s.groupFull), true);
  assert.equal(repeatedTopic.available.some((s) => s.code === "TOPIC_REP"), true);

  // When no candidates have known offer rates, sorting falls back cleanly to code.
  const allNullOffers = recommend(
    { ...catalog, offerTerms: [] },
    areas,
    PROFILES,
    {
      course: "c",
      version: "1",
      pathway: "p",
      profiles: ["math"],
      completed: [],
      planned: [],
    },
  );
  assert.deepEqual(
    allNullOffers.available.map((s) => s.code),
    ["RATE_HIGH", "RATE_LOW", "RATE_MID", "RATE_NULL", "TOPIC_REP"],
  );
});

test("catalog subject outside pathway satisfies prerequisite without entering unknownCodes", () => {
  const { catalog, areas, student } = makeFixture();
  catalog.subjects.EXT001 = {
    code: "EXT001",
    name: "Cálculo Externo",
    hours: 60,
    hoursSource: "test",
    syllabus: null,
    isTopic: false,
    offers: [],
  };
  catalog.courses[0].versions[0].pathways[0].subjects.OPT001 = {
    group: "OP",
    period: null,
    prerequisites: ["EXT001"],
  };

  const result = recommend(catalog, areas, PROFILES, {
    ...student,
    completed: ["EXT001"],
  });

  assert.deepEqual(result.unknownCodes, []);
  assert.equal(result.available.some((s) => s.code === "OPT001"), true);
});

test("omits parenthesized area when its label matches the profile name", () => {
  const { catalog, areas, student } = makeFixture();
  areas.subjects.OPT004 = { primary: "data_ai", secondary: [], reviewed: false };
  areas.subjects.OPT005 = { primary: "software", secondary: [], reviewed: false };
  areas.subjects.OPT007 = { primary: "security", secondary: [], reviewed: false };

  const dataAiResult = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["data-ai"],
  });
  const dataAiSubject = dataAiResult.available.find((s) => s.code === "OPT004");
  assert.ok(dataAiSubject);
  assert.deepEqual(dataAiSubject.reasons, ["Combina com Dados e IA."]);

  const dataAiOtherArea = dataAiResult.available.find((s) => s.code === "OPT003");
  assert.ok(dataAiOtherArea);
  assert.deepEqual(dataAiOtherArea.reasons, [
    "Combina com Dados e IA (estatística).",
    "Destrava 1 matéria com afinidade.",
  ]);

  const softwareResult = recommend(catalog, areas, PROFILES, {
    ...student,
    profiles: ["software"],
  });
  const softwareSubject = softwareResult.available.find((s) => s.code === "OPT005");
  assert.ok(softwareSubject);
  assert.deepEqual(softwareSubject.reasons, ["Combina com Engenharia de Software."]);

  const softwareOtherArea = softwareResult.available.find((s) => s.code === "OPT008");
  assert.ok(softwareOtherArea);
  assert.deepEqual(softwareOtherArea.reasons, [
    "Combina com Engenharia de Software (interação humano-computador).",
  ]);

  // Low affinity also omits a repeated area label for a single profile.
  const securityProfile: Profile = {
    id: "security",
    name: "Segurança",
    weights: { security: 1 },
  };
  const lowResult = recommend(catalog, areas, [...PROFILES, securityProfile], {
    ...student,
    profiles: ["security"],
  });
  const lowSubject = lowResult.blocked.find((s) => s.code === "OPT007");
  assert.ok(lowSubject);
  assert.equal(lowSubject.level, "low");
  assert.deepEqual(lowSubject.reasons, ["Afinidade baixa com Segurança."]);

  // When two profiles share an area, keep the area label because the other profile has a different name.
  const mlProfile: Profile = {
    id: "ml",
    name: "Aprendizado",
    weights: { data_ai: 3 },
  };
  const sharedAreaResult = recommend(catalog, areas, [...PROFILES, mlProfile], {
    ...student,
    profiles: ["data-ai", "ml"],
  });
  const sharedAreaSubject = sharedAreaResult.available.find((s) => s.code === "OPT004");
  assert.ok(sharedAreaSubject);
  assert.deepEqual(sharedAreaSubject.reasons, [
    "Combina com Dados e IA e Aprendizado (dados e IA).",
    "Serve para as duas áreas que você escolheu.",
  ]);
});

