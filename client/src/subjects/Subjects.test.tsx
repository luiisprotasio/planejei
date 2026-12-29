import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { Catalog, Entry, Subject } from "../../../shared/types.ts";
import { blocksOf, fakeAnimations, removeFakeAnimations, type Call } from "./motionFake.ts";
import { SubjectBrowser, Subjects } from "./Subjects.tsx";

const subject = (code: string, name: string, extra: Partial<Subject> = {}): Subject => ({
  code,
  name,
  hours: 60,
  hoursSource: null,
  syllabus: `Ementa de ${name}.`,
  isTopic: false,
  offers: [],
  ...extra,
});

const entry = (period: number | null, prerequisites: string[] | null): Entry => ({
  group: period === null ? "op" : "ob",
  period,
  prerequisites,
});

const groups = [
  { id: "ob", name: "Obrigatórias", minHours: 0, maxHours: 0, kind: "list" as const },
  { id: "op", name: "Optativas", minHours: 0, maxHours: 0, kind: "list" as const },
];

const version = (id: string, current: boolean, subjects: Record<string, Entry>) => ({
  id,
  current,
  totalHours: 0,
  maxSemesters: null,
  sources: [],
  pathways: [{ id: "01", name: `Percurso ${id}`, groups, subjects }],
});

const fixture: Catalog = {
  sources: {},
  offerTerms: [],
  courses: [
    {
      id: "cc",
      name: "Computação",
      versions: [
        version("2019", false, { MAT001: entry(1, []), DCC001: entry(1, []) }),
        version("2024", true, {
          DCC002: entry(2, ["DCC001"]),
          DCC003: entry(null, null),
          DCC001: entry(1, []),
          MAT001: entry(1, []),
        }),
      ],
    },
    { id: "si", name: "Sistemas", versions: [version("2025", true, { MAT001: entry(1, []) })] },
  ],
  subjects: {
    DCC001: subject("DCC001", "Programação"),
    DCC002: subject("DCC002", "Estruturas de Dados"),
    DCC003: subject("DCC003", "Tópicos em Visão", { hours: null, syllabus: null }),
    MAT001: subject("MAT001", "Cálculo I"),
  },
};

const search = (text: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Buscar por nome ou código" }), {
    target: { value: text },
  });

const names = () => [...document.querySelectorAll(".subjects-name")].map((element) => element.textContent);

const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });

async function open(name: string) {
  const summary = screen.getByText(name, { selector: ".subjects-name" }).closest("summary")!;
  const item = summary.closest("details")!;
  fireEvent.click(summary);
  await within(item).findByText("Carga horária");
  return within(item);
}

/** The text under one title of an open subject. */
const answer = (item: ReturnType<typeof within>, title: string) =>
  item.getByText(title, { selector: "dt" }).nextElementSibling!.textContent;

describe("list", () => {
  test("starts on the current version, required subjects first, by period and name", () => {
    render(<SubjectBrowser catalog={fixture} />);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Currículo" }).value).toBe("2024");
    expect(names()).toEqual(["Cálculo I", "Programação", "Estruturas de Dados", "Tópicos em Visão"]);
    expect(screen.getByRole("status").textContent).toBe("4 matérias");
  });

  test.each([
    ["programacao", "Programação"],
    ["PROGRAMAÇÃO", "Programação"],
    ["  estruturas   de ", "Estruturas de Dados"],
    ["mat001", "Cálculo I"],
    ["topicos em visao", "Tópicos em Visão"],
  ])("finds %j", (text, name) => {
    render(<SubjectBrowser catalog={fixture} />);
    search(text);
    expect(names()).toEqual([name]);
    expect(screen.getByRole("status").textContent).toBe("1 matéria");
  });

  test.each(["zzz", "(.*", "[", "<img src=x onerror=alert(1)>"])(
    "says that nothing was found for %j, with the waiting scene",
    (text) => {
      render(<SubjectBrowser catalog={fixture} />);
      search(text);
      expect(names()).toEqual([]);
      expect(screen.getByRole("status").textContent).toBe("Nenhuma matéria encontrada.");
      expect(document.querySelector("img")!.getAttribute("src")).toContain("no-espera-light");
      expect(document.querySelectorAll("img")).toHaveLength(1);
    },
  );

  test("changes the scene with the theme", async () => {
    document.documentElement.dataset.theme = "dark";
    render(<SubjectBrowser catalog={fixture} />);
    search("zzz");
    const scene = () => document.querySelector("img")!.getAttribute("src");
    expect(scene()).toContain("no-espera-dark");
    await act(async () => {
      document.documentElement.dataset.theme = "light";
    });
    expect(scene()).toContain("no-espera-light");
  });

  test("filters required and other subjects, together with the search", () => {
    render(<SubjectBrowser catalog={fixture} />);
    fireEvent.click(screen.getByRole("radio", { name: "Optativas e outras" }));
    expect(names()).toEqual(["Tópicos em Visão"]);
    fireEvent.click(screen.getByRole("radio", { name: "Obrigatórias" }));
    search("dcc");
    expect(names()).toEqual(["Programação", "Estruturas de Dados"]);
  });

  test("changes with course and version", () => {
    render(<SubjectBrowser catalog={fixture} />);
    choose("Currículo", "2019");
    expect(names()).toEqual(["Cálculo I", "Programação"]);
    choose("Curso", "si");
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Currículo" }).value).toBe("2025");
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Percurso" }).value).toBe("01");
    expect(names()).toEqual(["Cálculo I"]);
  });
});

test("shows names that come in capital letters as readable text", async () => {
  const catalog = structuredClone(fixture);
  catalog.subjects.DCC001!.name = "ALGORITMOS E ESTRUTURAS DE DADOS II";
  catalog.courses[0]!.versions[1]!.pathways[0]!.name = "BACH./NÚCLEO GERAL";
  render(<SubjectBrowser catalog={catalog} />);
  expect(screen.getByRole("option", { name: "Bach./Núcleo Geral" })).toBeTruthy();
  search("algoritmos e");
  expect(names()).toEqual(["Algoritmos e Estruturas de Dados II"]);
  search("");
  const structures = await open("Estruturas de Dados");
  expect(answer(structures, "Pré-requisitos")).toBe("DCC001 Algoritmos e Estruturas de Dados II");
});

test("writes out a pathway name too long for the field", () => {
  const long = "BACHARELADO COM PERFIL EM MATEMÁTICA/NÚCLEO AVANÇADO/NÚCLEO GERAL";
  const catalog = structuredClone(fixture);
  catalog.courses[0]!.versions[1]!.pathways[0]!.name = long;
  render(<SubjectBrowser catalog={catalog} />);
  expect(screen.getByText("Bacharelado com Perfil em Matemática/Núcleo Avançado/Núcleo Geral", { selector: "p" })).toBeTruthy();
  choose("Curso", "si");
  expect(document.querySelector(".subjects-full-name")).toBeNull();
});

describe("a filter that the pathway has nothing of", () => {
  const status = () => screen.getByRole("status").textContent;
  const filter = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

  test("says that the common core has no electives", () => {
    render(<Subjects />);
    choose("Curso", "computacao");
    filter("Optativas e outras");
    expect(status()).toBe("O tronco comum não tem optativas.");

    search("calculo");
    expect(status()).toBe("Nenhuma matéria encontrada.");
    search("   ");
    expect(status()).toBe("O tronco comum não tem optativas.");
  });

  test.each([
    ["Optativas e outras", { DCC001: entry(1, []) }, "O percurso Núcleo Geral não tem optativas."],
    ["Obrigatórias", { DCC001: entry(null, []) }, "O percurso Núcleo Geral não tem obrigatórias."],
  ])("names any other pathway: %s", (kind, subjects, text) => {
    const catalog = structuredClone(fixture);
    const [pathway] = catalog.courses[1]!.versions[0]!.pathways;
    pathway!.name = "NÚCLEO GERAL";
    pathway!.subjects = subjects;
    render(<SubjectBrowser catalog={catalog} />);
    choose("Curso", "si");
    filter(kind);
    expect(status()).toBe(text);
  });
});

test("suggests removing the filter only when one is on", () => {
  render(<SubjectBrowser catalog={fixture} />);
  search("zzz");
  expect(screen.getByText("Tente parte do nome ou o código.")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Obrigatórias" }));
  expect(screen.getByText("Tente o filtro Todas em Mais opções.")).toBeTruthy();
});

describe("detail", () => {
  test("is only built when the subject is open", () => {
    render(<SubjectBrowser catalog={fixture} />);
    expect(screen.queryByText("Carga horária")).toBeNull();
  });

  test("tells hours, syllabus, what comes before and what comes after", async () => {
    render(<SubjectBrowser catalog={fixture} />);
    const programming = await open("Programação");
    expect(answer(programming, "Carga horária")).toBe("60 h");
    expect(answer(programming, "Ementa")).toBe("Ementa de Programação.");
    expect(answer(programming, "Pré-requisitos")).toBe("Não tem pré-requisito");
    expect(answer(programming, "O que ela abre")).toContain("DCC002 Estruturas de Dados");

    const structures = await open("Estruturas de Dados");
    expect(answer(structures, "Pré-requisitos")).toBe("DCC001 Programação");
  });

  test("does not take unknown for none", async () => {
    render(<SubjectBrowser catalog={fixture} />);
    const topics = await open("Tópicos em Visão");
    expect(answer(topics, "Carga horária")).toBe("Carga horária não publicada");
    expect(answer(topics, "Ementa")).toBe("Ementa não publicada");
    expect(answer(topics, "Pré-requisitos")).toBe("Pré-requisito não publicado");
    expect(topics.queryByText("Não tem pré-requisito")).toBeNull();
  });

  test("warns that what a subject opens may be incomplete", async () => {
    render(<SubjectBrowser catalog={fixture} />);
    expect(answer(await open("Programação"), "O que ela abre")).toContain("Pode haver outras");
    expect(answer(await open("Cálculo I"), "O que ela abre")).toBe(
      "Nenhum pré-requisito publicado cita esta matéria. Há matérias sem essa informação.",
    );
  });

  test("says that a subject opens nothing only when all prerequisites are published", async () => {
    render(<SubjectBrowser catalog={fixture} />);
    choose("Currículo", "2019");
    expect(answer(await open("Cálculo I"), "O que ela abre")).toBe(
      "Não é pré-requisito de outra matéria deste percurso.",
    );
  });
});

test("shows the published catalog", () => {
  render(<Subjects />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Consulta");
  expect(names().length).toBeGreaterThan(100);
});

describe("sector", () => {
  const catalog = structuredClone(fixture);
  catalog.courses[0]!.versions[1]!.pathways[0]!.subjects = {
    DCC001: entry(1, []),
    DCC002: entry(2, ["DCC001"]),
    MAT001: entry(1, []),
    MAT002: entry(2, []),
    MAT003: entry(null, []),
    EEE001: entry(null, []),
    SEMCODIGO: entry(null, []),
  };
  catalog.courses[1]!.versions[0]!.pathways[0]!.subjects = { MAT001: entry(1, []) };
  catalog.subjects.MAT002 = subject("MAT002", "Álgebra Linear", { hours: null });
  catalog.subjects.MAT003 = subject("MAT003", "Cálculo Numérico");
  catalog.subjects.EEE001 = subject("EEE001", "Circuitos");
  catalog.subjects.SEMCODIGO = subject("SEMCODIGO", "Atividade livre");

  const field = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Setor" });
  const options = () => [...field().options].map((option) => option.textContent);
  const filter = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
  const status = () => screen.getByRole("status").textContent;

  test("offers the sectors of the pathway, DCC first and then the largest, with a name only when confirmed", () => {
    render(<SubjectBrowser catalog={catalog} />);
    expect(field().value).toBe("");
    expect(options()).toEqual([
      "Todos",
      "DCC · Ciência da Computação (2)",
      "MAT · Matemática (3)",
      "EEE (1)",
      "Outros (1)",
    ]);
  });

  test("works together with the search without accents and with the kind, and keeps its count", () => {
    render(<SubjectBrowser catalog={catalog} />);
    choose("Setor", "MAT");
    expect(names()).toEqual(["Cálculo I", "Álgebra Linear", "Cálculo Numérico"]);
    search("calculo");
    expect(names()).toEqual(["Cálculo I", "Cálculo Numérico"]);
    filter("Obrigatórias");
    expect(names()).toEqual(["Cálculo I"]);
    expect(status()).toBe("1 matéria");
    expect(options()).toContain("MAT · Matemática (3)");
  });

  test("puts a code outside the format in Outros", () => {
    render(<SubjectBrowser catalog={catalog} />);
    choose("Setor", "Outros");
    expect(names()).toEqual(["Atividade livre"]);
  });

  test("goes back to Todos when the new course does not have it, and keeps the search", () => {
    render(<SubjectBrowser catalog={catalog} />);
    choose("Setor", "DCC");
    search("a");
    choose("Curso", "si");
    expect(field().value).toBe("");
    expect(names()).toEqual(["Cálculo I"]);
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("a");
    choose("Curso", "cc");
    expect(field().value).toBe("");
  });

  test("stays when the new course has it", () => {
    render(<SubjectBrowser catalog={catalog} />);
    choose("Setor", "MAT");
    choose("Curso", "si");
    expect(field().value).toBe("MAT");
  });

  test.each([
    ["EEE", "Obrigatórias", "", "O setor EEE não tem obrigatórias neste percurso.", "Tente o setor Todos ou o filtro Todas em Mais opções."],
    ["DCC", "Todas", "zzz", "Nenhuma matéria encontrada.", "Tente o setor Todos."],
    ["DCC", "Obrigatórias", "zzz", "Nenhuma matéria encontrada.", "Tente o setor Todos ou o filtro Todas em Mais opções."],
  ])("says what to change when the list of %s, %s and %j is empty", (sector, kind, query, message, hint) => {
    render(<SubjectBrowser catalog={catalog} />);
    choose("Setor", sector);
    filter(kind);
    search(query);
    expect(status()).toBe(message);
    expect(screen.getByText(hint)).toBeTruthy();
  });

  test("shows code, hours and period or group on each row", () => {
    render(<SubjectBrowser catalog={catalog} />);
    const row = (name: string) =>
      screen.getByText(name, { selector: ".subjects-name" }).nextElementSibling!.textContent;
    expect(row("Cálculo I")).toBe("MAT001 · 60 h · 1º período");
    expect(row("Álgebra Linear")).toBe("MAT002 · carga não publicada · 2º período");
    expect(row("Cálculo Numérico")).toBe("MAT003 · 60 h · Optativas");
  });

  test("writes out a long sector name under the field", () => {
    render(<SubjectBrowser catalog={catalog} />);
    expect(document.querySelector(".subjects-full-sector")).toBeNull();
    choose("Setor", "DCC");
    expect(document.querySelector(".subjects-full-sector")!.textContent).toBe("DCC · Ciência da Computação (2)");
  });
});

describe("more options", () => {
  const summary = () => screen.getByText("Mais opções").closest("summary")!;
  const catalog = structuredClone(fixture);
  catalog.courses[0]!.versions[1]!.pathways.push({ id: "02", name: "NÚCLEO GERAL", groups, subjects: {} });

  const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name, hidden: true }));

  test("tells in the closed summary that the list is filtered by kind", () => {
    render(<SubjectBrowser catalog={catalog} />);
    pick("Obrigatórias");
    expect(summary().closest("details")!.open).toBe(false);
    expect(summary().textContent).toBe("Mais opçõesMostrar: Obrigatórias");
    pick("Optativas e outras");
    expect(summary().textContent).toBe("Mais opçõesMostrar: Optativas e outras");
    choose("Percurso", "02");
    expect(summary().textContent).toBe("Mais opçõesCurrículo 2024 · Núcleo Geral · Mostrar: Optativas e outras");
    pick("Todas");
    expect(summary().textContent).toBe("Mais opçõesCurrículo 2024 · Núcleo Geral");
  });

  test("holds curriculum and pathway, closed, with the current ones chosen", () => {
    render(<SubjectBrowser catalog={catalog} />);
    const more = summary().closest("details")!;
    expect(more.open).toBe(false);
    for (const [name, value] of [["Currículo", "2024"], ["Percurso", "01"]] as const) {
      const select = screen.getByRole<HTMLSelectElement>("combobox", { name, hidden: true });
      expect(more.contains(select)).toBe(true);
      expect(select.value).toBe(value);
    }
    for (const name of ["Curso", "Setor"]) {
      expect(more.contains(screen.getByRole("combobox", { name }))).toBe(false);
    }
    expect(more.contains(screen.getByRole("searchbox"))).toBe(false);
    expect(more.contains(screen.getByRole("group", { name: "Mostrar", hidden: true }))).toBe(true);
    expect(summary().textContent).toBe("Mais opções");
  });

  test("tells in the summary a choice that is not the first one", () => {
    render(<SubjectBrowser catalog={catalog} />);
    choose("Percurso", "02");
    expect(summary().textContent).toBe("Mais opçõesCurrículo 2024 · Núcleo Geral");
    choose("Currículo", "2019");
    expect(summary().textContent).toBe("Mais opçõesCurrículo 2019 · Percurso 2019");
    choose("Currículo", "2024");
    expect(summary().textContent).toBe("Mais opções");
  });

  test("lets a long name in the summary break after a slash, not in the middle of a word", () => {
    const slashed = structuredClone(catalog);
    slashed.courses[0]!.versions[1]!.pathways[1]!.name = "AVANÇADO/NÚCLEO/GERAL";
    render(<SubjectBrowser catalog={slashed} />);
    choose("Percurso", "02");
    const meta = summary().querySelector(".subjects-meta")!;
    expect(meta.querySelectorAll("wbr")).toHaveLength(2);
    expect(meta.textContent).toBe("Currículo 2024 · Avançado/Núcleo/Geral");
  });
});

describe("motion", () => {
  let calls: Call[];
  beforeEach(() => (calls = fakeAnimations()));
  afterEach(removeFakeAnimations);

  const list = () => document.querySelector(".subjects-list");

  test("typing in the search animates nothing", () => {
    render(<SubjectBrowser catalog={fixture} />);
    for (const text of ["p", "pr", "pro", "zzz", "", "mat"]) search(text);
    expect(calls).toEqual([]);
  });

  test("another filter or course fades the new list in, all at once", () => {
    render(<SubjectBrowser catalog={fixture} />);
    expect(calls).toEqual([]);
    fireEvent.click(screen.getByRole("radio", { name: "Obrigatórias" }));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.target).toBe(list());
    expect(calls[0]!.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(calls[0]!.options).toMatchObject({ duration: 150, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });

    search("p");
    expect(calls).toHaveLength(1);
    choose("Currículo", "2019");
    expect(calls).toHaveLength(2);
    search("");
    choose("Curso", "si");
    expect(calls.at(-1)!.target).toBe(list());
    expect(calls).toHaveLength(3);
  });

  test("another sector fades the new list in", () => {
    render(<SubjectBrowser catalog={fixture} />);
    choose("Setor", "DCC");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.target).toBe(list());
  });

  test("reads a duration that the build wrote in seconds", () => {
    document.documentElement.style.setProperty("--fast", ".15s");
    render(<SubjectBrowser catalog={fixture} />);
    fireEvent.click(screen.getByRole("radio", { name: "Obrigatórias" }));
    expect(calls[0]!.options.duration).toBe(150);
  });

  test("the content of a subject is there as it opens, and stays while it closes", () => {
    render(<SubjectBrowser catalog={fixture} />);
    const summary = screen.getByText("Programação", { selector: ".subjects-name" }).closest("summary")!;
    fireEvent.click(summary);
    const item = within(summary.closest("details")!);
    expect(item.getByText("Carga horária")).toBeTruthy();
    fireEvent.click(summary);
    expect(item.getByText("Carga horária")).toBeTruthy();
  });

  const css = readFileSync(join(import.meta.dirname, "subjects.css"), "utf8");

  test("the height only moves for who accepts motion", () => {
    const moving = blocksOf(css, "@media (prefers-reduced-motion: no-preference)").join("");
    expect(moving).toMatch(/::details-content\s*\{[^}]*height var\(--base\)/);
    expect(css.match(/height var\(/g)).toHaveLength(moving.match(/height var\(/g)!.length);
    expect(css).toMatch(/::details-content\s*\{[^}]*opacity var\(--base\)/);
  });

  test("the row lights up and the arrow walks 3px under a mouse", () => {
    const mouse = blocksOf(css, "@media (hover: hover) and (pointer: fine)").join("");
    expect(mouse).toMatch(/summary:hover\s*\{[^}]*background: var\(--surface\)/);
    expect(mouse).toMatch(/summary:hover svg\s*\{[^}]*translate: 3px;/);
  });

  test("uses only the motion variables, and leaves reduced motion to the site rule", () => {
    expect(css).not.toMatch(/[\d.]m?s\b/);
    expect(css).not.toContain("prefers-reduced-motion: reduce");
  });
});
