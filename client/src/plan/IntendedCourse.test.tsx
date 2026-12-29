import { fireEvent, render, screen, within } from "@testing-library/react";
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
const subject = (name: string) => within(screen.getByText(name, { selector: "li > .subject-name" }).closest("li")!);
const scenes = () => [...document.querySelectorAll("main img")].map((img) => img.getAttribute("src"));

describe("in the setup", () => {
  function openSetup() {
    location.hash = "#/plano";
    render(<App />);
  }
  function create(period: string) {
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: period } });
    fireEvent.click(button("Criar meu plano"));
  }

  test.each(catalog.courses.map(({ id }) => id))("appears only for Computação: %s", (course) => {
    openSetup();
    choose("Seu curso", course);
    expect(field() !== null).toBe(course === "computacao");
  });

  test("starts with none, and creates the plan of the core", () => {
    openSetup();
    choose("Seu curso", "computacao");
    expect(options(FIELD)).toEqual(["Nenhum ainda", "Ciência da Computação", "Sistemas de Informação"]);
    expect(select(FIELD).selectedOptions[0]!.textContent).toBe("Nenhum ainda");
    create("4");
    expect(saved()).toEqual({ ...core, profiles: [] });
  });

  test("with a course, offers its pathways in the curriculum of the core, and its limit", () => {
    openSetup();
    choose("Seu curso", "computacao");
    choose(FIELD, "bsi");
    expect(select("Seu curso").value).toBe("computacao");
    expect(options("Currículo")).toEqual(["2024 (atual)"]);
    expect(options("Percurso")).toEqual(["Núcleo Geral e Avançado", "Núcleo Geral, Complementar e Avançado"]);
    choose("Percurso", "02");
    create("16");
    expect(screen.getByRole("alert").textContent).toBe("Digite um número inteiro de 1 a 15.");
    create("4");
    expect(saved()).toMatchObject({ course: "bsi", version: "2024", pathway: "02", entry: "computacao" });
  });

  test("another course forgets the intended one", () => {
    openSetup();
    choose("Seu curso", "computacao");
    choose(FIELD, "bsi");
    choose("Seu curso", "bcc");
    create("4");
    expect(saved().course).toBe("bcc");
    expect("entry" in saved()).toBe(false);
  });
});

describe("in the plan", () => {
  test.each(["bcc", "bsi", "bec"])("does not appear for who chose %s directly", (course) => {
    const version = catalog.courses.find(({ id }) => id === course)!.versions[0]!;
    open({ course, version: version.id, pathway: version.pathways[0]!.id, entry: undefined });
    expect(field()).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Sugestões" })).toBeTruthy();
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

  test("with none, shows only the core and an invitation in the place of the suggestions", () => {
    open();
    expect(select(FIELD).selectedOptions[0]!.textContent).toBe("Nenhum ainda");
    expect(screen.queryByRole("combobox", { name: "Para qual semestre?" })).toBeNull();
    expect(screen.getByText(/Escolha um curso pretendido para simular o resto/)).toBeTruthy();
    fireEvent.click(button("Escolher curso pretendido"));
    expect(document.activeElement).toBe(select(FIELD));

    choose(FIELD, "bcc");
    expect(select("Para qual semestre?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Escolher curso pretendido" })).toBeNull();
  });

  test("changing keeps everything, saves at once, does not ask and is announced", () => {
    const semesters = [["DCC206", "DCC604"], ["MAT040"], []];
    open({ semesters });
    select(FIELD).focus();
    const kept = { completed: core.completed, semesters, currentPeriod: 4, profiles: ["data-ai"], entry: "computacao" };
    for (const [course, text] of [
      ["bcc", "Curso pretendido: Ciência da Computação."],
      ["bsi", "Curso pretendido: Sistemas de Informação. 2 avisos novos no plano."],
      ["computacao", "Curso pretendido: nenhum ainda. 1 aviso novo no plano."],
    ] as const) {
      choose(FIELD, course);
      expect(saved()).toMatchObject({ ...kept, course });
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(announced()).toBe(text);
      expect(document.querySelector("[data-announcer]")!.getAttribute("aria-live")).toBe("polite");
      expect(document.activeElement).toBe(select(FIELD));
    }
  });

  test("a subject out of the new course stays, and the warning says so with the name of the course", () => {
    open({ course: "bcc", pathway: "01", semesters: [["MAT040"]] });
    expect(subject("Equações Diferenciais C").queryByText(/^Fora do/)).toBeNull();
    choose(FIELD, "bsi");
    expect(subject("Equações Diferenciais C").getByText("Fora do currículo 2024 de Sistemas de Informação.")).toBeTruthy();
    expect(subject("Equações Diferenciais C").queryByText(UNPUBLISHED)).toBeNull();
    expect(announced()).toBe("Curso pretendido: Sistemas de Informação. 1 aviso novo no plano.");
    choose(FIELD, "computacao");
    expect(subject("Equações Diferenciais C").getByText("Fora do tronco comum de Computação.")).toBeTruthy();
  });

  test("a subject of the course without published prerequisites keeps its own warning", () => {
    open({ course: "bsi", pathway: "01", semesters: [["DCC049"]] });
    expect(screen.getByText(UNPUBLISHED, { selector: ".semester *" })).toBeTruthy();
  });

  test("a completed subject out of the new course also stays with the warning", async () => {
    open({ course: "bcc", pathway: "01", completed: [...core.completed, "MAT040"] });
    choose(FIELD, "bsi");
    fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
    const others = within(await screen.findByRole("group", { name: "Optativas e outras" }));
    expect(others.getByText("Equações Diferenciais C")).toBeTruthy();
    expect(others.getByText("Fora do currículo 2024 de Sistemas de Informação.")).toBeTruthy();
  });

  test("the core has no electives, so their group appears only with something in it", async () => {
    open();
    fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
    await screen.findByRole("group", { name: "1º período" });
    const others = () => screen.queryByRole("group", { name: "Optativas e outras" });
    expect(others()).toBeNull();
    choose(FIELD, "bcc");
    expect(within(others()!).getByRole("searchbox")).toBeTruthy();
  });

  test("what the core does not have can still leave the completed ones, and the focus stays in the section", async () => {
    open({ completed: [...core.completed, "MAT040"] });
    fireEvent.click(screen.getByRole("heading", { level: 2, name: "Já cursei" }));
    const others = within(await screen.findByRole("group", { name: "Optativas e outras" }));
    expect(others.queryByRole("searchbox")).toBeNull();
    fireEvent.click(others.getByRole("button", { name: "Remover Equações Diferenciais C" }));
    expect(saved().completed).toEqual(core.completed);
    expect(screen.queryByRole("group", { name: "Optativas e outras" })).toBeNull();
    expect(document.activeElement).toBe(document.querySelector(".completed > summary"));
  });

  test("a plan over the limit of the new course loses nothing, warns and does not grow", () => {
    const semesters = Array.from({ length: 13 }, (_, index) => (index === 12 ? ["DCC206"] : []));
    open({ semesters });
    expect(button("Adicionar semestre")).toBeTruthy();
    choose(FIELD, "bsi");
    expect(saved().semesters).toEqual(semesters);
    expect(
      screen.getByText(
        "O plano vai até o 16º período, e o máximo de Sistemas de Informação é 15. Não apaguei nada, mas não dá para acrescentar outro semestre.",
      ),
    ).toBeTruthy();
    expect(announced()).toContain("O plano passa do máximo de semestres do curso.");
    expect(screen.queryByRole("button", { name: "Adicionar semestre" })).toBeNull();
    expect(screen.queryByText("Este é o máximo de semestres do curso.")).toBeNull();

    choose(FIELD, "bcc");
    expect(screen.queryByText(/^O plano vai até/)).toBeNull();
    expect(button("Adicionar semestre")).toBeTruthy();
  });

  test("a period over the limit also warns, with a single semester", () => {
    open({ currentPeriod: 25 });
    choose(FIELD, "bsi");
    expect(screen.getByText(/^O plano vai até o 25º período/)).toBeTruthy();
  });

  test("the whole core in the plan is not the whole course", () => {
    open();
    expect(screen.getByText("O tronco comum está completo.")).toBeTruthy();
    expect(screen.queryByText("Obrigatórias e optativas distribuídas.")).toBeNull();
    expect(scenes()).toEqual([]);
    choose(FIELD, "bcc");
    expect(screen.queryByText("O tronco comum está completo.")).toBeNull();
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
    expect(select("Seu curso").value).toBe("computacao");
  });
});
