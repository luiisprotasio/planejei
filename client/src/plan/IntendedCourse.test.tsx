import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { createPlan } from "../../../shared/plan.ts";
import type { Plan } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog } from "../data.ts";

const KEY = "planejei.plan";
const FIELD = "Curso pretendido";
const UNPUBLISHED = "Pré-requisito não publicado; confira com o colegiado.";
const core = createPlan(catalog, {
  course: "computacao",
  version: "2024",
  pathway: "01",
  profiles: ["data-ai"],
  currentPeriod: 4,
});
const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan;

function open(changes: Partial<Plan> = {}, hash = "#/plano") {
  localStorage.setItem(KEY, JSON.stringify({ ...core, ...changes }));
  location.hash = hash;
  return render(<App />);
}

const select = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const choose = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
const field = () => screen.queryByRole("combobox", { name: FIELD });
const button = (name: string) => screen.getByRole("button", { name });
const options = (name: string) => [...select(name).options].map(({ textContent }) => textContent);
const announced = () => document.querySelector("[data-announcer]")!.textContent;
const card = (code: string) => document.querySelector<HTMLElement>(`[data-subject="${code}"]`)!.textContent;
const periods = () => document.querySelectorAll("[data-column]").length;
const scenes = () => [...document.querySelectorAll("main img")].map((img) => img.getAttribute("src"));

describe("in the plan", () => {
  test.each(["bcc", "bsi", "bec"])("does not appear for who chose %s directly", (course) => {
    const version = catalog.courses.find(({ id }) => id === course)!.versions[0]!;
    open({ course, version: version.id, pathway: version.pathways[0]!.id, entry: undefined });
    expect(field()).toBeNull();
    expect(screen.queryByRole("button", { name: "Escolher curso pretendido" })).toBeNull();
  });

  test("a saved entry with an unrelated course opens without the field", () => {
    const version = catalog.courses.find(({ id }) => id === "bec")!.versions[0]!;
    open({ course: "bec", version: version.id, pathway: version.pathways[0]!.id });
    expect(screen.getByRole("heading", { level: 2, name: "Engenharia de Computação" })).toBeTruthy();
    expect(field()).toBeNull();
  });

  test("a plan of the core saved without the entry can still change", () => {
    open({ entry: undefined });
    choose(FIELD, "bcc");
    expect(saved()).toMatchObject({ course: "bcc", entry: "computacao" });
  });

  test("with none, shows only the core and an invitation after the last period", () => {
    open();
    expect(select(FIELD).selectedOptions[0]!.textContent).toBe("Nenhum ainda");
    expect(screen.getByText(/Escolha um curso pretendido para simular o resto/)).toBeTruthy();
    fireEvent.click(button("Escolher curso pretendido"));
    expect(document.activeElement).toBe(select(FIELD));

    choose(FIELD, "bcc");
    expect(screen.queryByRole("button", { name: "Escolher curso pretendido" })).toBeNull();
  });

  test("changing keeps everything, saves at once, does not ask and is announced", () => {
    const semesters = [["DCC206", "DCC604"], ["MAT040"], []];
    open({ semesters });
    select(FIELD).focus();
    const kept = { completed: core.completed, currentPeriod: 4, profiles: ["data-ai"], entry: "computacao" };
    for (const [course, text] of [
      ["bcc", "Curso pretendido: Ciência da Computação."],
      ["bsi", "Curso pretendido: Sistemas de Informação."],
      ["computacao", "Curso pretendido: nenhum ainda."],
    ] as const) {
      choose(FIELD, course);
      expect(saved()).toMatchObject({ ...kept, course });
      // The new course may bring subjects; what was there stays where it was.
      semesters.forEach((codes, index) => expect(saved().semesters[index]).toEqual(expect.arrayContaining(codes)));
      expect(screen.queryByRole("dialog")).toBeNull();
      // How many warnings depends on what the new course brings.
      expect(announced()).toMatch(new RegExp(`^${text}( \\d+ avisos? novos? no plano\\.)?$`));
      expect(document.querySelector("[data-announcer]")!.getAttribute("aria-live")).toBe("polite");
      expect(document.activeElement).toBe(select(FIELD));
    }
  });

  test("a subject out of the new course stays, and the warning says so with the name of the course", () => {
    open({ course: "bcc", pathway: "01", semesters: [["MAT040"]] });
    expect(card("MAT040")).not.toContain("Fora do");
    choose(FIELD, "bsi");
    expect(card("MAT040")).toContain("Fora do currículo 2024 de Sistemas de Informação.");
    expect(card("MAT040")).not.toContain(UNPUBLISHED);
    expect(announced()).toBe("Curso pretendido: Sistemas de Informação. 1 aviso novo no plano.");
    choose(FIELD, "computacao");
    expect(card("MAT040")).toContain("Fora do tronco comum de Computação.");
  });

  test("a subject of the course without published prerequisites keeps its own warning", () => {
    open({ course: "bsi", pathway: "01", semesters: [["DCC049"]] });
    expect(card("DCC049")).toContain(UNPUBLISHED);
  });

  test("a completed subject out of the new course also stays with the warning", () => {
    open({ course: "bcc", pathway: "01", completed: [...core.completed, "MAT040"] });
    choose(FIELD, "bsi");
    expect(card("MAT040")).toContain("Fora do currículo 2024 de Sistemas de Informação.");
  });

  test("a plan over the limit of the new course loses nothing, warns and does not grow", () => {
    const semesters = Array.from({ length: 13 }, (_, index) => (index === 12 ? ["DCC206"] : []));
    open({ semesters });
    choose(FIELD, "bsi");
    expect(saved().semesters.length).toBeGreaterThanOrEqual(13);
    expect(saved().semesters[12]).toContain("DCC206");
    expect(
      screen.getByText(
        "O plano vai até o 16º período, e o máximo de Sistemas de Informação é 15. Não apaguei nada, mas não dá para acrescentar outro semestre.",
      ),
    ).toBeTruthy();
    expect(announced()).toContain("O plano passa do máximo de semestres do curso.");
    const before = periods();
    fireEvent.click(button("Adicionar"));
    fireEvent.click(button("Próximo período"));
    expect(periods()).toBe(before);
    expect(announced()).toBe("O máximo de Sistemas de Informação é de 15 períodos. Não dá para acrescentar outro.");

    choose(FIELD, "bcc");
    expect(screen.queryByText(/^O plano vai até/)).toBeNull();
  });

  test("a period over the limit also warns, with a single semester", () => {
    open({ currentPeriod: 25 });
    choose(FIELD, "bsi");
    expect(screen.getByText(/^O plano vai até o \d+º período/)).toBeTruthy();
  });

  test("the whole core done is not the whole course", () => {
    const version = catalog.courses.find(({ id }) => id === "computacao")!.versions[0]!;
    open({ completed: Object.keys(version.pathways[0]!.subjects) });
    expect(screen.queryByText("Obrigatórias e optativas distribuídas.")).toBeNull();
    expect(scenes()).toEqual([]);
  });

  test("reloading keeps the choice", () => {
    const first = open();
    choose(FIELD, "bsi");
    first.unmount();
    render(<App />);
    expect(select(FIELD).selectedOptions[0]!.textContent).toBe("Sistemas de Informação");
    expect(screen.getByRole("heading", { level: 2, name: "Computação" })).toBeTruthy();
  });

  test("the home screen starts from Computação", () => {
    open({ course: "bsi", pathway: "01" }, "#/");
    expect(select("Curso").value).toBe("computacao");
  });
});
