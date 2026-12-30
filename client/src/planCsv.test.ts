import { describe, expect, test } from "vitest";
import { startPlan, regularPast, withPast } from "../../shared/plan.ts";
import type { Plan } from "../../shared/types.ts";
import { catalog, profiles } from "./data.ts";
import { MAX_CSV_BYTES, planFromCsv, planToCsv, type CsvError } from "./planCsv.ts";

const base: Plan = {
  schema: 1,
  course: "bcc",
  version: "2019",
  pathway: "01-02",
  profiles: ["software", "math"],
  currentPeriod: 3,
  completed: ["DCC203", "DCC999"],
  past: [["DCC203"], ["DCC219"]],
  semesters: [["DCC221"], [], ["DCC203"]],
};
const sample = planToCsv(catalog, base);

/** Same plan, ignoring the order of `completed`. */
const sorted = (plan: Plan): Plan => ({ ...plan, completed: [...plan.completed].sort() });

function read(text: string): Plan {
  const result = planFromCsv(catalog, text);
  if ("error" in result) throw new Error(result.error);
  return result.plan;
}

const errorOf = (text: string): CsvError | undefined => {
  const result = planFromCsv(catalog, text);
  return "error" in result ? result.error : undefined;
};

describe("planToCsv", () => {
  test("writes the identification, one row per card and the end line", () => {
    const lines = sample.split("\r\n");
    expect(lines.slice(0, 7)).toEqual([
      "\uFEFFPlanejei;formato 1",
      "Curso;curso bcc;Ciência da Computação",
      "Currículo;currículo 2019;2019",
      "Percurso;percurso 01-02;BACH./NÚCLEO AVANÇADO/NÚCLEO GERAL",
      "Áreas;área software;Engenharia de Software;área math;Matemática",
      "Período atual;período 3",
      "Período;Código;Matéria;Carga;Situação",
    ]);
    expect(lines[7]).toBe(`período 1;DCC203;${catalog.subjects.DCC203.name};${catalog.subjects.DCC203.hours};Cursada`);
    expect(lines[8]).toMatch(/^período 2;DCC219;.*;Não cursada$/);
    expect(lines[9]).toMatch(/^período 3;DCC221;.*;Planejada$/);
    // Empty period, a topic planned again and a card done outside the board
    expect(lines[10]).toBe("período 4;;;;");
    expect(lines[11]).toMatch(/^período 5;DCC203;.*;Planejada$/);
    expect(lines.slice(12)).toEqual(["fora do quadro;DCC999;;;Cursada", "Fim do plano", ""]);
  });

  test("neutralizes text that a spreadsheet would read as a formula, and reads it back", () => {
    const codes = ["=1+1", "+A", "-B", "@C", "\tD", "'=E", "a;b", 'c"d', "e,f", "g\nh"];
    const plan: Plan = { ...base, completed: [], past: [[], []], semesters: [codes] };
    const text = planToCsv(catalog, plan);
    for (const cell of ["'=1+1", "'+A", "'-B", "'@C", "'\tD", "''=E"]) expect(text).toContain(cell);
    expect(text).not.toMatch(/(^|;)"?[=+\-@\t]/m);
    expect(read(text)).toEqual(plan);
  });
});

test("round trip in every course, curriculum and pathway with random plans", () => {
  let seed = 96;
  const random = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
  for (const course of catalog.courses) {
    for (const version of course.versions) {
      for (const pathway of version.pathways) {
        const ids = { course: course.id, version: version.id, pathway: pathway.id };
        const codes = [...Object.keys(pathway.subjects), "XXX999"];
        const code = () => codes[random(codes.length)];
        for (let round = 0; round < 20; round++) {
          const column = () => Array.from({ length: random(9) }, code);
          const past = Array.from({ length: random(5) }, column);
          const semesters = Array.from({ length: 1 + random(14) }, column);
          const completed = new Set([...past.flat(), ...semesters.flat()].filter(() => random(3) === 0));
          if (random(2)) completed.add(code());
          const plan: Plan = {
            schema: 1,
            ...ids,
            ...(course.id === "computacao" ? { entry: "computacao" as const } : {}),
            profiles: profiles.slice(random(profiles.length)).slice(0, random(3)).map(({ id }) => id),
            currentPeriod: past.length + 1,
            completed: [...completed],
            past,
            semesters,
          };
          expect(sorted(read(planToCsv(catalog, plan)))).toEqual(sorted(plan));
        }
        const setup = { ...ids, profiles: [], currentPeriod: 4 };
        const started = startPlan(catalog, setup, regularPast(catalog, setup));
        expect(sorted(read(planToCsv(catalog, started)))).toEqual(sorted(started));
      }
    }
  }
});

test("a plan without past comes back with it filled", () => {
  const { past: _past, ...old } = base;
  expect(sorted(read(planToCsv(catalog, old)))).toEqual(sorted(withPast(catalog, old)));
});

describe("after a spreadsheet saves the file", () => {
  const lines = sample.slice(1).split("\r\n").filter(Boolean);
  const cells = (line: string) => line.split(";");
  const quote = (cell: string) => `"${cell.replaceAll('"', '""')}"`;
  const variants: Record<string, string> = {
    "commas, padded and quoted": lines
      .map((line) => [...cells(line), "", ""].slice(0, 5).map((cell) => (cell.includes(",") ? quote(cell) : cell)).join(","))
      .join("\r\n"),
    tabs: lines.map((line) => cells(line).join("\t")).join("\n"),
    "every cell quoted": lines.map((line) => cells(line).map(quote).join(";")).join("\n"),
    "trailing separators and blank lines": `\n\n${lines.join(";;;\r\n;;;;\r\n\r\n")};;\r\n;;\r\n`,
    "without BOM": sample.slice(1),
    "decoded from Windows-1252": new TextDecoder("windows-1252").decode(
      Uint8Array.from(sample.slice(1), (char) => char.charCodeAt(0)),
    ),
    decomposed: sample.normalize("NFD"),
  };

  test.each(Object.keys(variants))("%s", (name) => {
    expect(sorted(read(variants[name]))).toEqual(sorted(base));
  });
});

describe("codes typed by hand", () => {
  test("loses the spaces around and takes the catalog's uppercase", () => {
    const edited = sample.replaceAll(";DCC203;", "; dcc203 ;").replace(";DCC999;", ";\u00a0DCC999 ;");
    expect(sorted(read(edited))).toEqual(sorted(base));
  });

  test("an unknown code stays as typed", () => {
    expect(read(sample.replace(";DCC221;", "; abc123 ;")).semesters[0]).toEqual(["abc123"]);
  });
});

describe("errors", () => {
  const swap = (from: string, to: string) => {
    expect(sample).toContain(from);
    return sample.replace(from, to);
  };

  test("a file cut at any point is never accepted", () => {
    for (let end = 0; end < sample.indexOf("Fim do plano") + "Fim do plano".length; end++) {
      expect(["not_planejei", "broken"], `cut at ${end}`).toContain(errorOf(sample.slice(0, end)));
    }
  });

  test.each<[string, string, CsvError]>([
    ["empty", "", "not_planejei"],
    ["another program", "a;b;c\n1;2;3\n", "not_planejei"],
    ["a newer format", swap("formato 1", "formato 2"), "newer_format"],
    ["a newer format with another body", "Planejei;formato 7\nqualquer coisa", "newer_format"],
    ["too big", sample + ";".repeat(MAX_CSV_BYTES), "too_big"],
    ["too big in bytes", "é".repeat(MAX_CSV_BYTES / 2 + 1), "too_big"],
    ["unknown course", swap("curso bcc", "curso xyz"), "unknown_course"],
    ["unknown curriculum", swap("currículo 2019", "currículo 1999"), "unknown_course"],
    ["unknown pathway", swap("percurso 01-02", "percurso 09"), "unknown_course"],
    ["unknown area", swap("área math", "área xyz"), "broken"],
    ["repeated area", swap("área math", "área software"), "broken"],
    ["entry that does not fit", swap("Áreas;", "Entrada;entrada xyz\r\nÁreas;"), "broken"],
    ["identifier without its word", swap("percurso 01-02", "01/02/2026"), "broken"],
    ["missing identification", swap("Período atual;período 3\r\n", ""), "broken"],
    ["missing period", swap("período 4;;;;\r\n", ""), "broken"],
    ["huge period number", swap("período 5", "período 999999999"), "broken"],
    ["current period beyond the board", swap("Período atual;período 3", "Período atual;período 9"), "broken"],
    ["unknown situation", swap(";Planejada", ";Talvez"), "broken"],
    ["row after the end", `${sample}período 1;DCC203;;;Cursada\r\n`, "broken"],
    ["planned card in a past period", swap(";Não cursada", ";Planejada"), "broken"],
    ["not taken card in the current period", swap(";Planejada", ";Não cursada"), "broken"],
    ["not taken card in a future period", swap(`${catalog.subjects.DCC203.hours};Planejada`, `${catalog.subjects.DCC203.hours};Não cursada`), "broken"],
    ["unknown identification line", swap("Áreas;", "Observação;teste\r\nÁreas;"), "broken"],
    ["repeated empty period", swap("período 4;;;;\r\n", "período 4;;;;\r\nperíodo 4;;;;\r\n"), "broken"],
    ["unterminated quote", swap("DCC219", '"DCC219'), "broken"],
  ])("%s", (_name, text, error) => {
    expect(errorOf(text)).toBe(error);
  });

  test("garbage never throws", () => {
    let seed = 7;
    const random = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    for (let round = 0; round < 500; round++) {
      const chars = [...sample];
      for (let edit = 0; edit <= random(5); edit++) {
        chars.splice(random(chars.length), random(40), [";", '"', "\n", "9", "=", ",", "\t"][random(7)]);
      }
      expect(() => planFromCsv(catalog, chars.join(""))).not.toThrow();
    }
  });
});
