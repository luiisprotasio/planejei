import { isDone, withPast } from "../../shared/plan.ts";
import type { Catalog, Plan } from "../../shared/types.ts";
import { profiles } from "./data.ts";
import { withoutManual } from "./manual.ts";
import { parsePlan } from "./storage.ts";

export type CsvError = "too_big" | "not_planejei" | "newer_format" | "broken" | "unknown_course";

export const MAX_CSV_BYTES = 200_000;

const TABLE_HEADER = ["Período", "Código", "Matéria", "Carga", "Situação"];
const OUTSIDE = "fora do quadro";
/** Last line of the file: without it, a file cut between two rows would pass as a shorter plan. */
const END = "Fim do plano";
const STATUS = { done: "Cursada", notDone: "Não cursada", planned: "Planejada" };
const LABELS = new Set(["Curso", "Currículo", "Percurso", "Entrada", "Áreas", "Período atual"]);
const ENTRY_COURSES = new Set(["computacao", "bcc", "bsi"]);
/** The first line, also after blank lines and with the separator a spreadsheet may have chosen. */
const SIGNATURE = /^(?:[ ;,\t]*\r?\n)*"?Planejei"?([;,\t])/;

function toCell(value: string): string {
  // A leading apostrophe keeps spreadsheets from reading text as a formula
  const safe = /^'*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;,\t\r\n"]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const fromCell = (value: string) => (/^'+[=+\-@\t\r]/.test(value) ? value.slice(1) : value);

export function planToCsv(catalog: Catalog, input: Plan): string {
  const plan = withoutManual(input.past ? input : withPast(catalog, input));
  const course = catalog.courses.find(({ id }) => id === plan.course);
  const pathway = course?.versions
    .find(({ id }) => id === plan.version)
    ?.pathways.find(({ id }) => id === plan.pathway);
  const past = plan.past ?? [];
  const columns = [...past, ...plan.semesters];

  const card = (period: string, code: string, status: string) => {
    const subject = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code] : undefined;
    return [period, code, subject?.name ?? "", String(subject?.hours ?? ""), status];
  };
  const cards = columns.flatMap((codes, column) => {
    const period = `período ${column + 1}`;
    if (codes.length === 0) return [[period, "", "", "", ""]];
    return codes.map((code) => {
      const notDone = column < past.length ? STATUS.notDone : STATUS.planned;
      return card(period, code, isDone(plan, code, column) ? STATUS.done : notDone);
    });
  });
  const onBoard = new Set(columns.flat());
  const outside = [...new Set(plan.completed)]
    .filter((code) => !onBoard.has(code))
    .map((code) => card(OUTSIDE, code, STATUS.done));

  const rows = [
    ["Planejei", "formato 1"],
    ["Curso", `curso ${plan.course}`, course?.name ?? ""],
    ["Currículo", `currículo ${plan.version}`, plan.version],
    ["Percurso", `percurso ${plan.pathway}`, pathway?.name ?? ""],
    ...(plan.entry ? [["Entrada", `entrada ${plan.entry}`, "Computação"]] : []),
    [
      "Áreas",
      ...plan.profiles.flatMap((id) => [`área ${id}`, profiles.find((item) => item.id === id)?.name ?? ""]),
    ],
    ["Período atual", `período ${plan.currentPeriod}`],
    TABLE_HEADER,
    ...cards,
    ...outside,
    [END],
  ];
  return `\uFEFF${rows.map((row) => row.map(toCell).join(";")).join("\r\n")}\r\n`;
}

/** Rows with content, without the empty cells a spreadsheet adds at the end. Null on an open quote. */
function parseRows(text: string, separator: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    while (row.length > 0 && row.at(-1) === "") row.pop();
    if (row.length > 0) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === separator) endCell();
    else if (char === "\n") endRow();
    else if (char !== "\r" || text[i + 1] !== "\n") cell += char;
  }
  if (quoted) return null;
  endRow();
  return rows;
}

/** A code typed by hand: without the spaces around, and as the catalog writes it when it knows it. */
function toCode(catalog: Catalog, cell: string): string {
  // Spaces only: a tab is part of the text that `toCell` neutralizes
  const code = fromCell(cell.replace(/^[ \u00a0]+|[ \u00a0]+$/g, ""));
  const upper = code.toUpperCase();
  return !Object.hasOwn(catalog.subjects, code) && Object.hasOwn(catalog.subjects, upper) ? upper : code;
}

/** `currículo 2019` → `2019`: every identifier carries a word so spreadsheets keep it as text. */
function identifier(word: string, cell: string | undefined): string | undefined {
  return cell?.startsWith(`${word} `) ? cell.slice(word.length + 1) : undefined;
}

export function planFromCsv(catalog: Catalog, text: string): { plan: Plan } | { error: CsvError } {
  if (text.length > MAX_CSV_BYTES || new TextEncoder().encode(text).length > MAX_CSV_BYTES) {
    return { error: "too_big" };
  }
  const content = text.replace(/^\uFEFF/, "").normalize("NFC");
  const signature = SIGNATURE.exec(content);
  if (!signature) return { error: "not_planejei" };

  const broken = { error: "broken" } as const;
  const format = /^"?formato (\d+)/.exec(content.slice(signature[0].length))?.[1];
  if (Number(format) > 1) return { error: "newer_format" };
  if (format !== "1") return broken;

  const rows = parseRows(content, signature[1]);
  if (!rows || rows.at(-1)?.join() !== END) return broken;
  const header = rows.findIndex((row) => row.join() === TABLE_HEADER.join());
  if (header < 0) return broken;

  const fields = new Map(rows.slice(1, header).map(([label, ...cells]) => [label, cells]));
  if (fields.size !== header - 1 || [...fields.keys()].some((label) => !LABELS.has(label))) return broken;
  const course = identifier("curso", fields.get("Curso")?.[0]);
  const version = identifier("currículo", fields.get("Currículo")?.[0]);
  const pathway = identifier("percurso", fields.get("Percurso")?.[0]);
  const currentPeriod = Number(identifier("período", fields.get("Período atual")?.[0]));
  const areas = fields.get("Áreas")?.filter((_, index) => index % 2 === 0).map((cell) => identifier("área", cell));
  if (!course || !version || !pathway || !currentPeriod || !areas) return broken;
  const entry = fields.has("Entrada") ? identifier("entrada", fields.get("Entrada")?.[0]) : null;

  const periods = new Map<number, string[]>();
  const completed = new Set<string>();
  const emptyPeriods = new Set<number>();
  for (const [period, cell, , , status, ...extra] of rows.slice(header + 1, -1)) {
    const number = Number(/^período ([1-9]\d{0,2})$/.exec(period)?.[1]);
    if ((!number && period !== OUTSIDE) || extra.length > 0) return broken;
    const codes = number ? (periods.get(number) ?? []) : [];
    if (number) periods.set(number, codes);
    const code = toCode(catalog, cell ?? "");
    if (!code) {
      if (!number || status || emptyPeriods.has(number)) return broken;
      emptyPeriods.add(number);
      continue;
    }
    // What was not done reads differently before and from the current period; outside the board it is done
    const notDone = number < currentPeriod ? STATUS.notDone : STATUS.planned;
    if (status !== STATUS.done && (!number || status !== notDone)) return broken;
    codes.push(code);
    if (status === STATUS.done) completed.add(code);
  }
  // Every period from the first to the last has a row, even an empty one
  const columns = Array.from({ length: periods.size }, (_, index) => periods.get(index + 1));
  if (!columns.every((column) => column !== undefined)) return broken;

  const known = catalog.courses
    .find(({ id }) => id === course)
    ?.versions.find(({ id }) => id === version)
    ?.pathways.some(({ id }) => id === pathway);
  if (!known) return { error: "unknown_course" };
  if (areas.some((area) => !profiles.some(({ id }) => id === area))) return broken;
  if (entry !== null && !(entry === "computacao" && ENTRY_COURSES.has(course))) return broken;

  const plan = parsePlan({
    schema: 1,
    course,
    version,
    pathway,
    ...(entry ? { entry } : {}),
    profiles: areas,
    currentPeriod,
    completed: [...completed],
    past: columns.slice(0, currentPeriod - 1),
    semesters: columns.slice(currentPeriod - 1),
  });
  return plan ? { plan } : broken;
}
