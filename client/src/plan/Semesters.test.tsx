import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Catalog, Plan } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog, profiles } from "../data.ts";
import { noAnswers } from "../start/answers.ts";
import { PlanPage } from "./PlanPage.tsx";

// The suggestions have their own tests; here they would add headings and texts to the queries.
vi.mock("./Suggestions.tsx", () => ({ Suggestions: () => null }));

const KEY = "planejei.plan";
const setup = { course: "bsi", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 };
const plan = createPlan(catalog, setup);
const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan;

const MAX = "Este é o máximo de semestres do curso.";
const UNKNOWN_MAX = "Não encontrei o máximo de semestres deste curso. Confira com o colegiado.";

function open(changes: Partial<Plan> = {}) {
  localStorage.setItem(KEY, JSON.stringify({ ...plan, ...changes }));
  location.hash = "#/plano";
  return render(<App />);
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const titles = () => screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent);
const semester = (period: number) =>
  within(screen.getByRole("heading", { level: 3, name: `${period}º período` }).closest("details")!);
const scenes = () => [...document.querySelectorAll("main img")].map((img) => img.getAttribute("src"));
const announced = () => document.querySelector("[data-announcer]")!.textContent;

function search(period: number, text: string) {
  fireEvent.click(button(`Adicionar matéria ao ${period}º período`));
  fireEvent.change(semester(period).getByRole("searchbox"), { target: { value: text } });
}

function move(name: string, to: string) {
  const select = screen.getByRole<HTMLSelectElement>("combobox", { name: `Semestre de ${name}` });
  const option = within(select).getByRole<HTMLOptionElement>("option", { name: to });
  fireEvent.change(select, { target: { value: option.value } });
}

async function openCompleted() {
  fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
  await screen.findByRole("group", { name: "1º período" });
}

/** The page alone, for a catalog that the site does not have. */
function Page({ from, start }: { from: Catalog; start: Plan }) {
  const [current, setCurrent] = useState<Plan | null>(start);
  return (
    <PlanPage
      catalog={from}
      profiles={profiles}
      theme="light"
      answers={noAnswers}
      onAnswersChange={() => {}}
      plan={current}
      recovered={false}
      saving
      onPlanChange={setCurrent}
    />
  );
}

describe("semesters", () => {
  test("titles follow the current period", () => {
    open();
    expect(titles()).toEqual(["4º período"]);
    fireEvent.click(button("Adicionar semestre"));
    expect(titles()).toEqual(["4º período", "5º período"]);
    expect(announced()).toBe("Adicionado: 5º período.");
    expect(saved().semesters).toEqual([[], []]);
  });

  test("stops at the limit of the course and moves the focus to the new semester", () => {
    open({ currentPeriod: 14 });
    expect(screen.queryByText(MAX)).toBeNull();
    fireEvent.click(button("Adicionar semestre"));
    expect(screen.queryByRole("button", { name: "Adicionar semestre" })).toBeNull();
    expect(screen.getByText(MAX)).toBeTruthy();
    expect(titles()).toEqual(["14º período", "15º período"]);
    expect(document.activeElement?.textContent).toContain("15º período");
  });

  test("without a known limit, warns once and lets add", () => {
    const from = structuredClone(catalog);
    from.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2024")!.maxSemesters = null;
    render(<Page from={from} start={{ ...plan, currentPeriod: 30 }} />);
    expect(screen.getByText(UNKNOWN_MAX)).toBeTruthy();
    fireEvent.click(button("Adicionar semestre"));
    expect(titles()).toEqual(["30º período", "31º período"]);
    expect(screen.queryByText(MAX)).toBeNull();
  });

  test("the first semester cannot be removed, and an empty last one goes without asking", () => {
    open();
    expect(screen.queryByRole("button", { name: /^Remover o/ })).toBeNull();
    fireEvent.click(button("Adicionar semestre"));
    fireEvent.click(button("Remover o 5º período"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(titles()).toEqual(["4º período"]);
    expect(document.activeElement).toBe(button("Adicionar semestre"));
  });

  test("removing the last semester with subjects asks first", () => {
    open({ semesters: [["DCC006"], ["DCC194", "DCC024"]] });
    button("Remover o 5º período").focus();
    fireEvent.click(button("Remover o 5º período"));
    const dialog = within(screen.getByRole("dialog", { name: "Remover o 5º período?" }));
    expect(dialog.getByText("As 2 matérias dele saem do plano.")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Manter semestre" }));
    expect(saved().semesters).toHaveLength(2);
    expect(document.activeElement).toBe(button("Remover o 5º período"));

    fireEvent.click(button("Remover o 5º período"));
    fireEvent.click(button("Remover semestre"));
    expect(saved().semesters).toEqual([["DCC006"]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(announced()).toBe("Removido: 5º período.");
    expect(document.activeElement).toBe(button("Adicionar semestre"));
    // The dialog is still fading out, so its question cannot change.
    expect(screen.getByText("Remover o 5º período?")).toBeTruthy();
    expect(screen.getByText("As 2 matérias dele saem do plano.")).toBeTruthy();
  });

  test("shows the hours, and how many subjects have unknown hours", () => {
    open({ semesters: [["DCC006", "DCC206", "TGI004"], ["DCC194", "DCC024", "DCC097"], ["DCC097", "DCC098"], []] });
    expect(semester(4).getByText("180 h")).toBeTruthy();
    expect(semester(5).getByText("120 h, mais 1 matéria sem carga conhecida")).toBeTruthy();
    expect(semester(6).getByText("0 h, mais 2 matérias sem carga conhecida")).toBeTruthy();
    expect(semester(7).getByText("0 h")).toBeTruthy();
  });
});

describe("subjects of a semester", () => {
  test.each(["organizacao de computadores i", "dcc006"])("adds by searching %j", (text) => {
    open();
    search(4, text);
    fireEvent.click(semester(4).getByRole("button", { name: /^Organização de Computadores I DCC006/ }));
    expect(saved().semesters).toEqual([["DCC006"]]);
    expect(announced()).toBe("Adicionada ao 4º período: Organização de Computadores I.");
    // Ready for the next one.
    const field = semester(4).getByRole<HTMLInputElement>("searchbox");
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("");
  });

  test("the search opens with the focus, one at a time, and closes", () => {
    open({ semesters: [[], []] });
    search(4, "x");
    expect(document.activeElement).toBe(semester(4).getByRole("searchbox"));
    fireEvent.click(button("Adicionar matéria ao 5º período"));
    expect(screen.getAllByRole("searchbox")).toHaveLength(1);
    fireEvent.click(semester(5).getByRole("button", { name: "Fechar busca" }));
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  test("says why a subject of the plan is not in the search; a topic can repeat", () => {
    open({ semesters: [["DCC006", "DCC049"]] });
    search(4, "DCC006");
    expect(semester(4).getByText(/já está no plano ou entre as cursadas/)).toBeTruthy();
    fireEvent.change(semester(4).getByRole("searchbox"), { target: { value: "zzz" } });
    expect(semester(4).getByText("Nenhuma matéria encontrada.")).toBeTruthy();
    fireEvent.change(semester(4).getByRole("searchbox"), { target: { value: "DCC049" } });
    fireEvent.click(semester(4).getByRole("button", { name: /DCC049/ }));
    expect(saved().semesters).toEqual([["DCC006", "DCC049", "DCC049"]]);
  });

  test("moves with the select, and the focus goes along", () => {
    open({ semesters: [["DCC006", "DCC049", "DCC049"], []] });
    move("Organização de Computadores I", "5º período");
    expect(saved().semesters).toEqual([["DCC049", "DCC049"], ["DCC006"]]);
    expect(announced()).toBe("Movida para o 5º período: Organização de Computadores I.");
    expect(document.activeElement).toBe(
      semester(5).getByRole("combobox", { name: "Semestre de Organização de Computadores I" }),
    );
  });

  test("moves only one of the repeated topics", () => {
    open({ semesters: [["DCC049", "DCC049"], []] });
    const [select] = screen.getAllByRole("combobox", { name: "Semestre de Tópicos em Sistemas de Informação" });
    fireEvent.change(select!, { target: { value: "1" } });
    expect(saved().semesters).toEqual([["DCC049"], ["DCC049"]]);
  });

  test("removes, and the focus stays in the semester", () => {
    open({ semesters: [["DCC006", "TGI004"]] });
    fireEvent.click(button("Remover Organização de Computadores I"));
    expect(saved().semesters).toEqual([["TGI004"]]);
    expect(document.activeElement?.textContent).toContain("4º período");
    expect(announced()).toBe("Removida do 4º período: Organização de Computadores I.");
  });
});

describe("warnings", () => {
  test("names the prerequisites that are missing", () => {
    open({ completed: ["DCC216"], semesters: [["DCC206"]] });
    expect(semester(4).getByText("Falta cursar Estrutura de Dados antes.")).toBeTruthy();
    expect(semester(4).getByText("1 aviso")).toBeTruthy();
  });

  test("joins more than one name", () => {
    open({ completed: [], semesters: [["DCC206"]] });
    expect(semester(4).getByText("Falta cursar Matemática Discreta e Estrutura de Dados antes.")).toBeTruthy();
  });

  test("tells an unpublished prerequisite from a missing one, without the scene", () => {
    open({ semesters: [["DCC049"]] });
    expect(semester(4).getByText("Pré-requisito não publicado; confira com o colegiado.")).toBeTruthy();
    expect(scenes()).toEqual([]);
  });

  test("removing a prerequisite points to the subject that needed it", () => {
    open({ completed: ["DCC216", "DCC219"], semesters: [["DCC221"], ["DCC206"]] });
    expect(screen.queryByText(/Falta cursar/)).toBeNull();
    fireEvent.click(button("Remover Estrutura de Dados"));
    expect(semester(5).getByText("Falta cursar Estrutura de Dados antes.")).toBeTruthy();
    expect(announced()).toBe("Removida do 4º período: Estrutura de Dados. 1 aviso novo no plano.");
  });

  test("a warning that moves with the subject is not announced as new", () => {
    open({ semesters: [["DCC049"], []] });
    move("Tópicos em Sistemas de Informação", "5º período");
    expect(announced()).toBe("Movida para o 5º período: Tópicos em Sistemas de Informação.");
  });

  test("unmarking a completed prerequisite also does", async () => {
    open({ semesters: [["DCC206"]] });
    await openCompleted();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Estrutura de Dados/ }));
    expect(semester(4).getByText("Falta cursar Estrutura de Dados antes.")).toBeTruthy();
  });

  test.each(["XYZ999", "constructor", "__proto__"])("%s, out of the catalog, warns and can be removed", (code) => {
    open({ semesters: [[code, "DCC006"]] });
    expect(semester(4).getByText("Matéria fora do catálogo atual.")).toBeTruthy();
    expect(semester(4).getByText("60 h, mais 1 matéria sem carga conhecida")).toBeTruthy();
    fireEvent.click(button(`Remover ${code}`));
    expect(saved().semesters).toEqual([["DCC006"]]);
    expect(screen.queryByText("Matéria fora do catálogo atual.")).toBeNull();
  });
});

describe("completed subjects", () => {
  test("are grouped by period, and one can be unmarked and marked", async () => {
    open();
    await openCompleted();
    const third = within(screen.getByRole("group", { name: "3º período" }));
    const box = third.getByRole<HTMLInputElement>("checkbox", { name: /^Probabilidade/ });
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(saved().completed).not.toContain("EST032");
    expect(third.getByRole<HTMLInputElement>("checkbox", { name: "Todo o 3º período" }).indeterminate).toBe(true);
    expect(announced()).toBe("Desmarcada: Probabilidade.");
    fireEvent.click(box);
    expect(saved().completed).toContain("EST032");
    expect(announced()).toBe("Marcada como cursada: Probabilidade.");
  });

  test("a whole period is marked, leaves the semesters, and is unmarked", async () => {
    open({ completed: ["DCC206"], semesters: [["DCC006", "DCC194"]] });
    await openCompleted();
    const whole = screen.getByRole<HTMLInputElement>("checkbox", { name: "Todo o 4º período" });
    expect(screen.getByRole("checkbox", { name: /Organização de Computadores I .*está no 4º período/ })).toBeTruthy();
    fireEvent.click(whole);
    expect([...saved().completed].sort()).toEqual(["CAD163", "DCC006", "DCC206", "TGI004"]);
    expect(saved().semesters).toEqual([["DCC194"]]);
    expect(whole.checked).toBe(true);
    fireEvent.click(whole);
    expect(saved().completed).toEqual([]);
  });

  test("electives come from the search and can leave, also the ones out of the catalog", async () => {
    open({ completed: ["OLD001"], semesters: [["DCC049"]] });
    await openCompleted();
    const others = within(screen.getByRole("group", { name: "Optativas e outras" }));
    expect(others.getByText("Matéria fora do catálogo atual.")).toBeTruthy();
    fireEvent.change(others.getByRole("searchbox"), { target: { value: "topicos em sistemas" } });
    fireEvent.click(others.getByRole("button", { name: /DCC049/ }));
    expect(saved()).toMatchObject({ completed: ["OLD001", "DCC049"], semesters: [[]] });
    fireEvent.click(others.getByRole("button", { name: "Remover OLD001" }));
    expect(saved().completed).toEqual(["DCC049"]);
  });

  test("the search of electives leaves out the required ones, which have their boxes above", async () => {
    open();
    await openCompleted();
    const others = within(screen.getByRole("group", { name: "Optativas e outras" }));
    const found = () => others.queryAllByRole("button").map(({ textContent }) => textContent);
    expect(found().length).toBeGreaterThan(0);
    expect(found().filter((text) => /º período/.test(text!))).toEqual([]);
    fireEvent.change(others.getByRole("searchbox"), { target: { value: "DCC006" } });
    expect(found()).toEqual([]);
    // Neither in the plan nor completed, so it says where to look.
    expect(others.getByText("O que você buscou está mais acima, nas caixas dos períodos ou entre as cursadas.")).toBeTruthy();
  });
});

describe("mascot", () => {
  const old = { ...setup, version: "2019", pathway: "01-01" };
  const pathway = catalog.courses
    .find(({ id }) => id === "bsi")!
    .versions.find(({ id }) => id === "2019")!.pathways[0]!;
  const every = Object.keys(pathway.subjects);

  test("shows the locked scene, in the version of the theme, until nothing is missing", () => {
    open({ completed: ["DCC216"], semesters: [["DCC206"]] });
    expect(scenes()).toEqual([expect.stringContaining("no-pre-requisito-light")]);
    expect(screen.getByText("1 matéria ainda está trancada.")).toBeTruthy();
    fireEvent.click(button("Usar tema escuro"));
    expect(scenes()).toEqual([expect.stringContaining("no-pre-requisito-dark")]);
    fireEvent.click(button("Remover Algoritmos I"));
    expect(scenes()).toEqual([]);
  });

  test("shows the finished scene when the hours are certain, and says what is out of the count", () => {
    open({ ...createPlan(catalog, old), completed: every });
    expect(scenes()).toEqual([expect.stringContaining("no-concluido-light")]);
    expect(screen.getByText("Obrigatórias e optativas distribuídas.")).toBeTruthy();
    expect(screen.getByText(/Formação Livre \(120 h\)/)).toBeTruthy();
    fireEvent.click(button("Usar tema escuro"));
    expect(scenes()).toEqual([expect.stringContaining("no-concluido-dark")]);
  });

  test("a locked subject comes before the finished scene", () => {
    const completed = every.filter((code) => code !== "DCC073" && code !== "DCC046");
    open({ ...createPlan(catalog, old), completed, semesters: [["DCC073"], ["DCC046"]] });
    expect(scenes()).toEqual([expect.stringContaining("no-pre-requisito-light")]);
  });

  test("does not say that the plan is finished when the data does not allow it", () => {
    const now = catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ current }) => current)!;
    open({ completed: Object.keys(now.pathways[0]!.subjects) });
    expect(scenes()).toEqual([]);
    expect(screen.getByText(/não consigo confirmar a carga de optativas/)).toBeTruthy();
  });
});

describe("big plan", () => {
  const codes = Object.keys(
    catalog.courses.find(({ id }) => id === "bsi")!.versions.find(({ id }) => id === "2024")!.pathways[0]!.subjects,
  );
  const semesters = Array.from({ length: 15 }, (_, i) => codes.slice(i * 8, i * 8 + 8));

  test("15 full semesters show every subject, and all of them close and open together", () => {
    open({ currentPeriod: 1, completed: [], semesters });
    expect(titles()).toHaveLength(15);
    expect(screen.getAllByRole("combobox", { name: /^Semestre de/ })).toHaveLength(120);
    fireEvent.click(button("Recolher todos"));
    const closed = () => [...document.querySelectorAll<HTMLDetailsElement>(".semester")].filter((d) => !d.open);
    expect(closed()).toHaveLength(15);
    fireEvent.click(button("Abrir todos"));
    expect(closed()).toHaveLength(0);
  });

  test("moving to a closed semester opens it", () => {
    open({ semesters: [["DCC006"], []] });
    fireEvent.click(button("Recolher todos"));
    move("Organização de Computadores I", "5º período");
    expect(document.querySelectorAll<HTMLDetailsElement>(".semester")[1]!.open).toBe(true);
  });
});

test("one red button on the page, and reloading keeps everything", async () => {
  const first = open();
  expect([...document.querySelectorAll(".primary")].filter((b) => !b.closest("dialog"))).toHaveLength(1);
  fireEvent.click(button("Adicionar semestre"));
  search(5, "interacao humano");
  fireEvent.click(semester(5).getByRole("button", { name: /DCC194/ }));
  await openCompleted();
  fireEvent.click(screen.getByRole("checkbox", { name: /^Probabilidade/ }));
  const before = saved();
  first.unmount();

  render(<App />);
  expect(titles()).toEqual(["4º período", "5º período"]);
  expect(semester(5).getByText("Interação Humano-Computador")).toBeTruthy();
  expect(before.completed).not.toContain("EST032");
  expect(saved()).toEqual(before);
});
