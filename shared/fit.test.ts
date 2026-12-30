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
// DCCXXX has no published syllabus yet.
const ACTIVITY_CODES = new Set(["ICE028", "DCCXXX"]);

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

// Subjects of the same family: in each area their scores stay within one point of each other.
const FAMILIES: Record<string, string[]> = {
  "Cálculos": ["MAT001", "MAT039", "MAT002", "MAT042"],
  "Álgebra Linear": ["MAT038", "MAT048", "MAT213"],
  "Álgebra Linear computacional": ["DCC639", "MAT235"],
  "Equações Diferenciais": ["MAT015", "MAT016", "MAT040", "MAT246", "MAT247"],
  "Álgebra abstrata": ["MAT008", "MAT034", "MAT232", "MAT233", "MAT237", "MAT238"],
  "Análise": ["MAT243", "MAT245", "MAT242", "MAT234", "MAT239"],
  "Probabilidades": ["EST032", "EST241", "EST230", "EST232", "EST028", "MAT240"],
  "Inferências": ["EST055", "EST231", "EST234", "EST235", "EST236", "EST088"],
  "Estatística básica": ["EST031", "EST034", "EST229", "EST082"],
  "Regressão e modelos": ["EST035", "EST079"],
  "Dados agrupados e no tempo": ["EST067", "EST089", "EST090", "EST169"],
  "Planejamento de Experimentos": ["EST017", "EST036"],
  "Amostragem": ["EST019", "EST037", "EST061"],
  "Atuária": ["EST047", "EST049", "EST050", "EST052"],
  "Físicas básicas": ["FIS065", "FIS069", "FIS086", "FIS087", "FIS152"],
  "Mecânicas": ["FIS034", "FIS036"],
  "Física Quântica": ["FIS073", "FIS088", "FIS120"],
  "Físicas experimentais": ["FIS151", "FIS153", "FIS154", "FIS155"],
  "Circuitos": ["ELE064", "ELE065", "ELE066"],
  "Laboratórios de circuitos": ["ELE028", "ELT089", "ELT090", "ELT095", "ELT618"],
  "Eletrônica": ["ELT084", "ELT085"],
  "Sistemas digitais": ["DCC114", "ELT124", "ELT029"],
  "Arquiteturas": ["DCC006", "DCC007", "INU035", "INU036", "DCC074"],
  "Introdução a sistemas": ["DCC075", "DCC218"],
  "Redes": ["DCC023", "DCC095", "DCC088", "INU041", "ELT091"],
  "Comunicações": ["ELT047", "ELT086"],
  "Comunicações aplicadas": ["ELT048", "ELT049", "ELT087"],
  "Compiladores": ["DCC053", "DCC054"],
  "Algoritmos": ["DCC206", "DCC207"],
  "Bancos de Dados": ["DCC011", "DCC222"],
  "Sistemas paralelos": ["DCC058", "DCC641", "DCC098"],
  "Segurança": ["DCC080", "DCC223"],
  "Interação Humano-Computador": ["DCC193", "DCC194", "DCC220"],
  "Introdução à Computação": ["DCC050", "DCC096"],
  "Engenharias de Software": ["DCC603", "DCC094", "DCC072"],
  "Aprendizados de Máquina": ["EEE059", "ICE147", "ICE148", "ICE181", "ICE182", "ELT075"],
  "Inteligência Artificial": ["DCC028", "DCC642", "INU040"],
  "Bioinformática": ["DCC079", "DCC186", "DCC187"],
  "Robótica": ["DCC039", "DCC041", "DCC042", "EEE056"],
};

// "family:area" pairs allowed to differ by more than one point, each with the reason.
const FAMILY_EXCEPTIONS = new Set<string>([
  // DCC072 has project, risk, people and cost management in its syllabus; the first course does not.
  "Engenharias de Software:product",
]);

// Themes of the latest term that teach the same matter as a subject, and so follow its scores.
const THEME_TWINS: [title: string, code: string][] = [
  ["Aprendizado de Máquina A", "ICE181"],
  ["Cibersegurança", "DCC080"],
  ["Engenharia de Usabilidade", "DCC193"],
  ["Introdução à Ciência dos Dados", "DCC212"],
  ["Introdução à Computação Visual", "DCC077"],
  ["TCC: Empreendimentos em Informática", "DCC055"],
  ["TCC: Fundamentos Estatísticos de Ciência dos Dados B", "DCC082"],
  ["TCC: Fundamentos da Teoria da Computação", "DCC129"],
  ["TCC: Interação Humano-Computadores", "DCC194"],
  ["TCC: Mineração de Dados", "DCC057"],
  ["TCC: Métodos Quantitativos", "DCC195"],
  ["TCC: Recuperação de Informação", "DCC076"],
  ["TCC: Static Program Analysis", "DCC097"],
  ["TCC: Teste de Software", "DCC089"],
  ["Tópicos Avançados em Programação Competitiva", "DCC084"],
];

// Theory and research has two halves, and the maths behind research counts as much as the theory.
const THEORY_REFERENCES: [codes: string[], low: number, high: number][] = [
  [["MAT001", "MAT039", "MAT002", "MAT042"], 4, 5],
  [["MAT038", "MAT048", "MAT213"], 5, 5],
  [["EST032", "EST241", "EST230", "EST232", "EST028", "MAT240"], 5, 6],
  [["EST055", "EST231", "EST234", "EST235", "EST236", "EST088", "EST035", "EST079", "EST017", "EST036"], 5, 7],
];

// Zero means "helps in nothing", which is rare: at most this share of the scores.
const MAX_ZERO_SHARE = 0.05;

// Course and area pairs where the catalog has fewer than five electives scored 7 or more.
const COVERAGE_EXCEPTIONS = new Set<string>([
  "bcc:hardware", // only DCC007, DCC041 and DCC042
  "bsi:hardware", // only DCC007, DCC041 and DCC042
  "bcd:software", // only DCC085, DCC089, DCC092 and DCC193
  "bec:math", // only MAT034, MAT047, MAT048 and DCC199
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

// The ones that are only in the general core list are never recommended, so they have no scores.
test("every subject of a curriculum has a key and no key is left over", () => {
  const scored = Object.keys(loadFit().subjects);
  const known = new Set(
    catalog.courses.flatMap(({ versions }) =>
      versions.flatMap(({ pathways }) => pathways.flatMap(({ subjects }) => Object.keys(subjects))),
    ),
  );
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

test("subjects of the same family score alike in every area", () => {
  const fit = loadFit();
  const apart: string[] = [];
  for (const [family, codes] of Object.entries(FAMILIES)) {
    for (const code of codes) assert.ok(fit.subjects[code], `${family}: ${code}`);
    for (const area of areaIds) {
      const points = codes.map((code) => score(fit, code, area));
      if (Math.max(...points) - Math.min(...points) > 1) apart.push(`${family}:${area}`);
    }
  }
  assert.deepEqual(apart.sort(), [...FAMILY_EXCEPTIONS].sort());
});

test("a theme follows the subject that teaches the same matter", () => {
  const fit = loadFit();
  for (const [title, code] of THEME_TWINS) {
    const theme = fit.topics[title];
    assert.ok(theme, title);
    for (const area of areaIds) {
      const points = theme.scores[area] ?? 0;
      assert.ok(Math.abs(points - score(fit, code, area)) <= 1, `${title} and ${code} in ${area}: ${points}`);
    }
  }
});

test("the maths behind research counts in theory and research", () => {
  const fit = loadFit();
  for (const [codes, low, high] of THEORY_REFERENCES) {
    for (const code of codes) {
      const points = score(fit, code, "theory");
      assert.ok(points >= low && points <= high, `${code} in theory: ${points}, expected ${low} to ${high}`);
    }
  }
});

test("a zero score is the exception, among subjects and among themes", () => {
  const fit = loadFit();
  for (const [name, entries] of Object.entries(fit)) {
    const scored = Object.values(entries as Record<string, Fit | null>).filter((value) => value !== null);
    const zeros = scored.reduce((total, value) => total + areaIds.filter((area) => !value.scores[area]).length, 0);
    const share = zeros / (scored.length * areaIds.length);
    assert.ok(share <= MAX_ZERO_SHARE, `${name}: ${zeros} zeros, ${(share * 100).toFixed(1)}%`);
  }
});
