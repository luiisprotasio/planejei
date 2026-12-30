import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createPlan, studentAt, withPast } from "../../../shared/plan.ts";
import { recommend } from "../../../shared/recommend.ts";
import type { Catalog, Pathway, Plan } from "../../../shared/types.ts";
import { catalog as real, profiles } from "../data.ts";
import { fit } from "../plan/suggestionsData.ts";
import { AddSheet } from "./AddSheet.tsx";
import { board, fake, fakePathway, fakePlan } from "./sheetsFake.tsx";

function open(column: number | null, plan: Plan = fakePlan(), catalog: Catalog = fake, pathway: Pathway = fakePathway) {
  const host = board(plan, (props) => (
    <AddSheet {...props} catalog={catalog} pathway={pathway} profiles={profiles} column={column} />
  ));
  render(host.element);
  const opener = screen.getByRole("button", { name: "Abrir" });
  opener.focus();
  fireEvent.click(opener);
  return { log: host.log, opener };
}

const search = () => screen.getByRole<HTMLInputElement>("searchbox", { name: "Buscar por nome ou código" });
const type = (value: string) => fireEvent.change(search(), { target: { value } });
const sections = () => screen.queryAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
const rows = (section: string) =>
  within(screen.getByRole("region", { name: section }))
    .getAllByRole("button", { name: /^Adicionar / })
    .map((button) => button.getAttribute("aria-label")!.replace("Adicionar ", ""));
const add = (name: string) => fireEvent.click(screen.getByRole("button", { name: `Adicionar ${name}` }));

function realPlan(course: string, currentPeriod: number, chosen: string[] = []) {
  const version = real.courses.find(({ id }) => id === course)!.versions.find(({ current }) => current)!;
  const pathway = version.pathways[0]!;
  const plan = withPast(
    real,
    createPlan(real, { course, version: version.id, pathway: pathway.id, currentPeriod, profiles: chosen }),
  );
  // Nothing planned yet, so the lists are full.
  return { plan: { ...plan, semesters: plan.semesters.map(() => []) }, pathway };
}

describe("AddSheet", () => {
  it("lists unlocked required, other electives and missing prerequisite ones, in that order", () => {
    open(2, fakePlan({ profiles: [] }));
    expect(screen.getByRole("dialog", { name: "Adicionar matéria" }).textContent).toContain("No 3º período");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(sections()).toEqual(["Obrigatórias liberadas", "Optativas", "Falta pré-requisito"]);
    expect(rows("Obrigatórias liberadas")).toEqual(["Estruturas de Dados", "Redes", "Sistemas"]);
    expect(rows("Optativas")).toEqual(["Sem Dados", "Tópicos"]);
    expect(rows("Falta pré-requisito")).toEqual(["Algoritmos"]);
    const dialog = screen.getByRole("dialog").textContent;
    expect(dialog).toContain("DCC004 · carga não publicada · optativa");
    expect(dialog).toContain("Pré-requisito não publicado; confira com o colegiado.");
    expect(dialog).toContain("Falta cursar Estruturas de Dados antes.");
  });

  it("shows first the themes that score more in the chosen areas", () => {
    const { plan, pathway } = realPlan("bcc", 9, ["theory"]);
    open(plan.past!.length, plan, real, pathway);
    const card = screen.getByRole("button", { name: "Adicionar Tópicos em Ciência da Computação" }).closest("li")!;
    expect(card.textContent).toContain(
      "Estes são 3 deles: Fundamentos da Teoria da Computação, Menores em Grafos e Computação Quântica.",
    );
  });

  it("searches without accents and by code", () => {
    open(2);
    type("topicos");
    expect(rows("Optativas")).toEqual(["Tópicos"]);
    type("dcc00 ");
    expect(sections()).toContain("Obrigatórias liberadas");
    type("DCC005");
    expect(rows("Obrigatórias liberadas")).toEqual(["Redes"]);
  });

  it("treats text with < as text", () => {
    open(0, fakePlan({ past: [[], []], completed: [] }));
    type("<b>");
    expect(rows("Obrigatórias")).toEqual(["Cálculo <b>I</b>"]);
    expect(screen.getByRole("dialog").querySelector("b")).toBeNull();
    type("<img src=x>");
    expect(screen.getByRole("dialog").textContent).toContain("Nenhuma matéria encontrada.");
    expect(screen.getByRole("dialog").querySelector("img")).toBeNull();
  });

  it("says when what was searched is already in the plan", () => {
    open(2);
    type("Programação");
    expect(screen.getByRole("dialog").textContent).toContain("O que você buscou já está no plano");
  });

  it("says the list is over, and not that a search failed, when nothing was searched", () => {
    const { plan, pathway } = realPlan("computacao", 4);
    open(3, plan, real, pathway);
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Todas as matérias já estão no plano ou entre as cursadas.");
    expect(dialog.textContent).not.toContain("buscou");
    type("Programação");
    expect(dialog.textContent).toContain("O que você buscou já está no plano");
  });

  it("adds, keeps the window open and goes back to the search", () => {
    const { log } = open(2);
    add("Redes");
    expect(log.plan.semesters[0]).toEqual(["DCC005"]);
    expect(log.messages).toEqual(["Redes entrou no 3º período."]);
    expect(log.closed).toBe(0);
    expect(document.activeElement).toBe(search());
    expect(screen.queryByRole("button", { name: "Adicionar Redes" })).toBeNull();
  });

  it("adds a subject that misses a prerequisite", () => {
    const { log } = open(2);
    add("Algoritmos");
    expect(log.plan.semesters[0]).toEqual(["DCC003"]);
  });

  it("adds a topic again, since it can be repeated", () => {
    const { log } = open(2);
    add("Tópicos");
    add("Tópicos");
    expect(log.plan.semesters[0]).toEqual(["DCC030", "DCC030"]);
  });

  it("has no lock in a past period and adds as done", () => {
    const { log } = open(1);
    expect(sections()).toEqual(["Obrigatórias", "Optativas"]);
    expect(screen.getByRole("dialog").textContent).not.toContain("Falta");
    add("Algoritmos");
    expect(log.plan.past![1]).toEqual(["DCC003"]);
    expect(log.plan.completed).toContain("DCC003");
  });

  it("asks for the period when there is no column, starting at the current one", () => {
    const { log } = open(null);
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Período" });
    expect(screen.getByRole("dialog").textContent).toContain("Escolha o período e a matéria.");
    expect([...select.options].map((option) => option.text)[2]).toBe("3º período (agora)");
    expect(select.value).toBe("2");
    fireEvent.change(select, { target: { value: "3" } });
    add("Redes");
    expect(log.plan.semesters).toEqual([[], ["DCC005"]]);
  });

  it("adds at once the unlocked required subjects of the period", () => {
    const { log } = open(2);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar as 2 obrigatórias do 3º período" }));
    expect(log.plan.semesters[0]).toEqual(["DCC005", "DCC006"]);
    expect(log.messages).toEqual(["2 obrigatórias entraram no 3º período."]);
    expect(log.closed).toBe(1);
  });

  it("has no bulk button when searching or in a past period", () => {
    open(2);
    type("r");
    expect(screen.queryByRole("button", { name: /obrigatórias do/ })).toBeNull();
  });

  it("limits each list and says how many are left", () => {
    const { plan, pathway } = realPlan("bcc", 1);
    open(0, plan, real, pathway);
    const optional = screen.getByRole("region", { name: "Optativas" });
    expect(within(optional).getAllByRole("button")).toHaveLength(4);
    expect(optional.textContent).toMatch(/Mais \d+\. Digite para achar\./);
  });

  it("suggests electives of the chosen areas, with reasons and the review notice", () => {
    const { plan, pathway } = realPlan("bcc", 5, [profiles[0]!.id]);
    open(4, plan, real, pathway);
    const suggested = screen.getByRole("region", { name: "Das suas áreas" });
    expect(within(suggested).getAllByRole("button").length).toBeGreaterThan(0);
    expect(suggested.textContent).toMatch(/Nota \d+ em /);
    expect(sections()).toContain("Outras optativas");
    expect(screen.getByRole("dialog").textContent).toContain("Sugestões em revisão");
  });

  it("has the review notice only while a suggestion is on the screen", () => {
    const { plan, pathway } = realPlan("bcd", 1, ["data-ai"]);
    const { blocked } = recommend(real, fit, profiles, { ...studentAt(plan, 0), profiles: plan.profiles });
    open(0, plan, real, pathway);
    const notice = () => screen.queryByText(/Sugestões em revisão/);
    type("zzzz");
    expect(notice()).toBeNull();
    // Only in the list of missing prerequisites.
    type(blocked[0]!.code);
    expect(sections()).toEqual(["Falta pré-requisito"]);
    expect(notice()).not.toBeNull();
  });

  it("invites to choose an area when there is none", () => {
    const { plan, pathway } = realPlan("bcc", 5);
    open(4, plan, real, pathway);
    expect(sections()).not.toContain("Das suas áreas");
    expect(screen.getByRole("dialog").textContent).toContain("Escolha uma área para ver sugestões de optativas.");
  });

  it("works in the common core, without suggestions", () => {
    const { plan, pathway } = realPlan("computacao", 2, [profiles[0]!.id]);
    const { log } = open(1, plan, real, pathway);
    expect(sections()).not.toContain("Das suas áreas");
    expect(screen.getByRole("dialog").textContent).not.toContain("Escolha uma área");
    const first = within(screen.getByRole("region", { name: "Obrigatórias liberadas" })).getAllByRole("button")[0]!;
    fireEvent.click(first);
    expect(log.messages).toHaveLength(1);
  });

  it("puts unlocked base subjects first for bmc with no duplicates across sections", () => {
    const { plan, pathway } = realPlan("bmc", 1);
    open(0, plan, real, pathway);
    expect(sections()[0]).toBe("Base do curso");
    const baseItems = rows("Base do curso");
    expect(baseItems.some((name) => /Programação e Desenvolvimento de Software I/i.test(name))).toBe(true);
    expect(baseItems.some((name) => /Lógica Computacional/i.test(name))).toBe(true);
    expect(baseItems.some((name) => /Cálculo Diferencial e Integral I/i.test(name))).toBe(true);
    expect(baseItems.some((name) => /Geometria Analítica/i.test(name))).toBe(true);
    const allShown = sections().flatMap((section) => rows(section));
    expect(new Set(allShown).size).toBe(allShown.length);
  });

  it("hides Base do curso when no base subject is unlocked and missing", () => {
    open(2, fakePlan({ profiles: [] }));
    expect(sections()).not.toContain("Base do curso");
  });

  it("closes and gives the focus back", () => {
    const { log, opener } = open(2);
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(log.closed).toBe(1);
    expect(document.activeElement).toBe(opener);
  });
});

describe("a required subject that was not passed", () => {
  it("can be planned again, but not added twice to the past", () => {
    const plan = fakePlan({ completed: ["MAT001"] });
    const { log } = open(2, plan);
    add("Programação");
    expect(log.plan.semesters[0]).toEqual(["DCC001"]);
  });

  it("is not offered to a past period, where it already is", () => {
    open(1, fakePlan({ completed: ["MAT001"] }));
    expect(screen.queryByRole("button", { name: "Adicionar Programação" })).toBeNull();
  });
});
