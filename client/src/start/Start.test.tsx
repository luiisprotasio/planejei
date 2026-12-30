import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { regularPast, startPlan } from "../../../shared/plan.ts";
import type { Plan, Setup } from "../../../shared/types.ts";
import { App } from "../App.tsx";
import { catalog, profiles } from "../data.ts";
import { planToCsv } from "../planCsv.ts";
import { fakeAnimations, removeFakeAnimations, type Call } from "../subjects/motionFake.ts";

const KEY = "planejei.plan";
const COURSE = "Qual é o seu curso?";
const INTENDED = "Já sabe qual curso quer seguir?";
const PERIOD = "Em que período você está?";
const AREAS = "Que áreas você quer seguir?";
const REVIEW = "Foi assim que você cursou?";
const ERROR = "Digite um número inteiro de 1 a 30.";

const saved = () => JSON.parse(localStorage.getItem(KEY)!) as Plan | null;
const title = () => screen.getByRole("heading", { level: 1 }).textContent;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (...names: string[]) => names.forEach((name) => fireEvent.click(button(name)));
const pressed = () => screen.queryAllByRole("button", { pressed: true }).map(({ textContent }) => textContent);
const select = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const choose = (name: string, value: string) => fireEvent.change(select(name), { target: { value } });
/** The closed part with the curriculum and the pathway. */
const fold = (name: string) => screen.getByText(name, { selector: "summary" }).closest("details")!;
const periods = () => screen.queryAllByRole("region", { name: /^\d+º período/ });
const linesOf = (period: number) => within(periods()[period - 1]!).queryAllByRole("listitem");
const foot = () => screen.getByText(/^Depois disso, você está no/).textContent;
const message = () => document.querySelector(".review-note [role=status]")!.textContent;

function other(value: string) {
  if (!screen.queryByRole("textbox", { name: "Qual?" })) click("Outro");
  fireEvent.change(screen.getByRole("textbox", { name: "Qual?" }), { target: { value } });
  click("Continuar");
}

function review(course = "Ciência da Computação", period = "4º") {
  click(course, period, "Continuar");
  expect(title()).toBe(REVIEW);
}

beforeEach(() => {
  location.hash = "#/plano";
});

describe("questions", () => {
  test.each(catalog.courses.map(({ id, name }) => [name, id]))("%s gets to the plan", (name, id) => {
    render(<App />);
    expect(title()).toBe(COURSE);
    click(name);
    if (id === "computacao") click("Ainda não sei");
    expect(title()).toBe(PERIOD);
    click("4º");
    expect(title()).toBe(AREAS);
    click("Continuar");
    expect(title()).toBe(REVIEW);
    expect(saved()).toBeNull();
    click("Cursei assim");
    expect(title()).toBe("Meu plano");
    const { versions } = catalog.courses.find((course) => course.id === id)!;
    const version = versions.find(({ current }) => current) ?? versions[0]!;
    const setup: Setup = {
      course: id,
      version: version.id,
      pathway: version.pathways[0]!.id,
      profiles: [],
      currentPeriod: 4,
      ...(id === "computacao" ? { entry: "computacao" } : {}),
    };
    expect(saved()).toEqual(startPlan(catalog, setup, regularPast(catalog, setup)));
  });

  test.each([
    ["Ciência da Computação", "bcc"],
    ["Sistemas de Informação", "bsi"],
  ])("who is in Computação can already want %s", (name, course) => {
    render(<App />);
    click("Computação");
    expect(title()).toBe(INTENDED);
    click(name, "2º", "Continuar", "Cursei assim");
    expect(saved()).toMatchObject({ course, version: "2024", pathway: "01", entry: "computacao" });
  });

  test("each step tells where it is and moves the focus to its title", () => {
    render(<App />);
    const progress = () => screen.queryByRole("img", { name: /^Passo/ })?.getAttribute("aria-label");
    expect(progress()).toBe("Passo 1 de 3");
    for (const [name, next, step] of [
      ["Computação", INTENDED, "Passo 1 de 3"],
      ["Ainda não sei", PERIOD, "Passo 2 de 3"],
      ["2º", AREAS, "Passo 3 de 3"],
      ["Continuar", REVIEW, undefined],
      ["Cursei assim", "Meu plano", undefined],
    ] as const) {
      click(name);
      expect(title()).toBe(next);
      expect(progress()).toBe(step);
      expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
    }
  });

  test("no area is the answer until one is chosen, and it clears the others", () => {
    const pressed = () =>
      screen.getAllByRole("button", { pressed: true }).map(({ textContent }) => textContent);
    render(<App />);
    click("Ciência da Computação", "2º");
    expect(pressed()).toEqual(["Ainda não sei minha área"]);
    expect(screen.getByText("Vou sugerir primeiro as matérias básicas e gerais.")).toBeTruthy();
    click("Matemática", "Dados e IA");
    expect(pressed()).toEqual(["Dados e IA", "Matemática"]);
    expect(screen.queryByText("Vou sugerir primeiro as matérias básicas e gerais.")).toBeNull();
    click("Ainda não sei minha área");
    expect(pressed()).toEqual(["Ainda não sei minha área"]);
    click("Continuar", "Cursei assim");
    expect(saved()!.profiles).toEqual([]);
  });

  test("in the common core, without a course yet, no elective is promised", () => {
    render(<App />);
    click("Computação", "Ainda não sei", "2º");
    expect(button("Ainda não sei minha área").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Vou sugerir primeiro as matérias básicas e gerais.")).toBeNull();
  });

  test("the 1st period goes straight to the plan", () => {
    render(<App />);
    click("Ciência da Computação", "1º", "Continuar");
    expect(title()).toBe("Meu plano");
    expect(saved()).toMatchObject({ course: "bcc", currentPeriod: 1, completed: [] });
  });

  test("the 1st period changes the curriculum and the pathway next to the areas", () => {
    render(<App />);
    click("Ciência da Computação", "4º");
    expect(screen.queryByRole("combobox")).toBeNull();
    click("Voltar", "1º");
    expect(screen.getByText("Vou montar o plano com a grade de Ciência da Computação, currículo 2024.")).toBeTruthy();
    choose("Currículo", "2019");
    const { pathways } = catalog.courses.find(({ id }) => id === "bcc")!.versions.find(({ id }) => id === "2019")!;
    choose("Percurso", pathways[1]!.id);
    click("Continuar");
    expect(saved()).toMatchObject({ version: "2019", pathway: pathways[1]!.id });
  });

  test.each([
    ["12", 11],
    ["30", 29],
  ])("the period %s shows %i past ones, over the maximum of the course too", (value, count) => {
    render(<App />);
    click("Ciência da Computação");
    other(value);
    click("Continuar");
    expect(periods()).toHaveLength(count);
    click("Cursei assim");
    expect(saved()!.currentPeriod).toBe(Number(value));
  });

  test.each(["0", "31", "2,5", "2.5", "", "  ", "cinco", "-3", "1e1"])("the period %j shows the error in the field", (value) => {
    render(<App />);
    click("Ciência da Computação");
    other(value);
    const field = screen.getByRole("textbox", { name: "Qual?" });
    expect(screen.getByRole("alert").textContent).toBe(ERROR);
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(title()).toBe(PERIOD);
    fireEvent.change(field, { target: { value: "9" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("accepts up to two areas, and a third takes the place of the first", () => {
    render(<App />);
    click("Ciência da Computação", "1º");
    const [first, second, third] = profiles;
    click(first!.name, second!.name);
    expect(pressed()).toEqual([first!.name, second!.name]);
    click(third!.name);
    expect(pressed()).toEqual([second!.name, third!.name]);
    click("Continuar");
    expect(saved()!.profiles).toEqual([second!.id, third!.id]);
  });

  test("going back keeps the answers", () => {
    render(<App />);
    click("Computação", "Sistemas de Informação");
    other("9");
    click(profiles[0]!.name, "Continuar");
    click("Tirar o 2º período");
    click("Voltar");
    expect(pressed()).toEqual([profiles[0]!.name]);
    click("Voltar");
    expect(pressed()).toEqual(["Outro"]);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Qual?" }).value).toBe("9");
    click("Voltar");
    expect(pressed()).toEqual(["Sistemas de Informação"]);
    click("Voltar");
    expect(pressed()).toEqual(["Computação"]);
    // The same answers also keep what changed in the review.
    click("Computação", "Sistemas de Informação");
    click("Continuar", "Continuar");
    expect(periods()).toHaveLength(7);
    // Another one fills it again.
    click("Voltar", "Voltar", "3º", "Continuar");
    expect(periods()).toHaveLength(2);
  });

  test("another course forgets the intended one", () => {
    render(<App />);
    click("Computação", "Sistemas de Informação", "Voltar", "Voltar", "Ciência da Computação", "2º", "Continuar", "Cursei assim");
    expect(saved()!.course).toBe("bcc");
    expect(saved()).not.toHaveProperty("entry");
  });

  test("another screen keeps the answers, and reloading starts again with nothing saved", async () => {
    const first = render(<App />);
    click("Ciência da Computação", "4º");
    fireEvent.click(screen.getByRole("link", { name: "Consulta" }));
    await screen.findByRole("heading", { level: 1, name: "Consulta" });
    history.back();
    await screen.findByRole("heading", { level: 1, name: AREAS });
    click("Continuar");
    expect(saved()).toBeNull();
    first.unmount();
    render(<App />);
    expect(title()).toBe(COURSE);
    expect(pressed()).toEqual([]);
  });

  test("the browser going back does not lose the saved plan", async () => {
    location.hash = "#/";
    render(<App />);
    fireEvent.click(screen.getByRole("link", { name: "Montar meu plano" }));
    await screen.findByRole("heading", { level: 1, name: COURSE });
    review();
    click("Cursei assim");
    const plan = saved();
    history.back();
    fireEvent.click(await screen.findByRole("link", { name: "Abrir meu plano" }));
    await screen.findByRole("heading", { level: 1, name: "Meu plano" });
    expect(saved()).toEqual(plan);
  });
});

describe("double tap", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fakeAnimations();
  });
  afterEach(() => {
    removeFakeAnimations();
    vi.useRealTimers();
  });
  /** In parts, because each change of the page starts the next timer. */
  const wait = (time: number) => {
    for (let passed = 0; passed < time; passed += 10) act(() => vi.advanceTimersByTime(10));
  };
  const tap = (element: Element, detail = 1) => fireEvent.click(element, { detail });

  test("on an answer does not skip a step", () => {
    render(<App />);
    wait(600);
    const course = button("Computação");
    tap(course);
    expect(course.getAttribute("aria-pressed")).toBe("true");
    wait(150);
    tap(course, 2);
    wait(1500);
    expect(title()).toBe(INTENDED);
    expect(pressed()).toEqual([]);
  });

  test("that ends on the next step does not answer it", () => {
    render(<App />);
    wait(600);
    tap(button("Ciência da Computação"));
    wait(440);
    expect(title()).toBe(PERIOD);
    tap(button("3º"), 2);
    wait(100);
    tap(button("3º"));
    wait(1500);
    expect(title()).toBe(PERIOD);
    expect(pressed()).toEqual([]);
    tap(button("3º"));
    wait(1500);
    expect(title()).toBe(AREAS);
  });
});

describe("curriculum and pathway", () => {
  const BOTH = "Mudar currículo ou percurso";

  test("stay closed in the review, so the periods come first, and open to change", () => {
    render(<App />);
    review();
    const details = fold(BOTH);
    expect(details.open).toBe(false);
    expect(within(details).getAllByRole("combobox", { hidden: true })).toHaveLength(2);
    expect(screen.queryAllByRole("combobox", { hidden: true })).toHaveLength(2);
    fireEvent.click(screen.getByText(BOTH));
    expect(details.open).toBe(true);
    choose("Currículo", "2019");
    expect(fold(BOTH)).toBe(details);
    expect(details.open).toBe(true);
  });

  test("stay closed next to the areas of the 1st period", () => {
    render(<App />);
    click("Ciência da Computação", "1º");
    expect(fold(BOTH).open).toBe(false);
  });

  test("with a single curriculum, only the pathway is there to change", () => {
    render(<App />);
    click("Ciência de Dados", "3º", "Continuar");
    const details = fold("Mudar percurso");
    expect(details.open).toBe(false);
    expect(within(details).getAllByRole("combobox", { hidden: true })).toHaveLength(1);
  });

  test("who entered through the core only gets the curricula of the core", () => {
    render(<App />);
    click("Computação", "Sistemas de Informação", "3º", "Continuar");
    fold(BOTH);
    expect([...select("Currículo").options].map(({ text }) => text)).toEqual(["2026 (novo)", "2024 (atual)"]);
  });
});

describe("graph of the steps", () => {
  let calls: Call[];
  beforeEach(() => {
    vi.useFakeTimers();
    calls = fakeAnimations();
  });
  afterEach(() => {
    removeFakeAnimations();
    vi.useRealTimers();
  });
  const wait = (time: number) => {
    for (let passed = 0; passed < time; passed += 10) act(() => vi.advanceTimersByTime(10));
  };
  const graph = () => screen.getByRole("img", { name: /^Passo/ });
  const step = () => graph().getAttribute("aria-label");
  const movedGraph = () => calls.some(({ target }) => target.classList.contains("start-progress"));

  test("stays in its place from the first question to the last, there and back", () => {
    render(<App />);
    const element = graph();
    for (const name of ["Computação", "Ainda não sei", "4º", "Voltar", "Voltar", "Voltar"]) {
      click(name);
      wait(1000);
      expect(graph()).toBe(element);
    }
    expect(title()).toBe(COURSE);
    expect(movedGraph()).toBe(false);
  });

  test("walks when the question leaves, before the next one comes", () => {
    render(<App />);
    click("Ciência da Computação");
    wait(230);
    expect(title()).toBe(COURSE);
    expect(step()).toBe("Passo 2 de 3");
    wait(1000);
    click("Voltar");
    expect(title()).toBe(PERIOD);
    expect(step()).toBe("Passo 1 de 3");
  });

  test("leaves with the last question to the review and to the plan, and comes back with it", () => {
    render(<App />);
    for (const name of ["Ciência da Computação", "2º"]) {
      click(name);
      wait(1000);
    }
    click("Continuar");
    expect(step()).toBe("Passo 3 de 3");
    expect(movedGraph()).toBe(true);
    wait(1000);
    expect(title()).toBe(REVIEW);
    calls.length = 0;
    click("Voltar");
    wait(1000);
    expect(step()).toBe("Passo 3 de 3");
    expect(movedGraph()).toBe(true);

    click("Voltar");
    wait(1000);
    click("1º");
    wait(1000);
    calls.length = 0;
    click("Continuar");
    expect(movedGraph()).toBe(true);
  });
});

describe("review", () => {
  const BCC: Setup = { course: "bcc", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 };
  const past = regularPast(catalog, BCC);
  const nameOf = (code: string) => catalog.subjects[code]!.name;

  test("starts from the regular curriculum, and says which one", () => {
    render(<App />);
    review();
    expect(screen.getByText(/^Preenchi com a grade de Ciência da Computação, currículo 2024\. Mude/)).toBeTruthy();
    expect([1, 2, 3].map((period) => linesOf(period).length)).toEqual(past.map(({ length }) => length));
    expect(foot()).toBe("Depois disso, você está no 4º período.");
  });

  test("takes a subject and puts it back, with the keyboard in the right place", () => {
    render(<App />);
    review();
    const before = linesOf(1).length;
    const take = () => within(linesOf(1)[0]!).getByRole("button");
    const name = take().getAttribute("aria-label");
    fireEvent.click(take());
    expect(linesOf(1)).toHaveLength(before - 1);
    expect(message()).toBe(`${nameOf(past[0]![0]!)} saiu.`);
    expect(document.activeElement).toBe(take());
    expect(button("Confirmar")).toBeTruthy();

    click("Desfazer");
    expect(linesOf(1)).toHaveLength(before);
    expect(take().getAttribute("aria-label")).toBe(name);
    expect(document.activeElement).toBe(take());
    expect(button("Cursei assim")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });

  test("the last subject of a period leaves the keyboard in the button that adds", () => {
    render(<App />);
    review("Ciência da Computação", "2º");
    for (const _ of past[0]!) fireEvent.click(within(linesOf(1)[0]!).getByRole("button"));
    expect(linesOf(1)).toHaveLength(0);
    expect(document.activeElement).toBe(button("Adicionar matéria ao 1º período"));
  });

  test("takes a period, renumbers the others and puts it back", () => {
    render(<App />);
    review();
    click("Tirar o 2º período");
    expect(periods()).toHaveLength(2);
    expect(linesOf(2)).toHaveLength(past[2]!.length);
    expect(message()).toBe("Tirei o 2º período. Os outros foram renumerados.");
    expect(foot()).toBe("Depois disso, você está no 3º período.");
    click("Desfazer");
    expect(periods()).toHaveLength(3);
    click("Tirar o 3º período");
    expect(message()).toBe("Tirei o 3º período.");
  });

  test("says every subject is already placed when nothing was searched", () => {
    render(<App />);
    click("Computação", "Ainda não sei", "4º", "Continuar", "Adicionar matéria ao 1º período");
    const dialog = within(screen.getByRole("dialog", { name: /^Adicionar matéria/ }));
    expect(dialog.getByText("Todas as matérias já estão em um dos períodos.")).toBeTruthy();
    fireEvent.change(dialog.getByRole("searchbox"), { target: { value: "Programação" } });
    expect(dialog.getByText("O que você buscou já está em um dos períodos.")).toBeTruthy();
  });

  test("adds a period and a subject of the course to it", () => {
    render(<App />);
    review();
    click("Adicionar período cursado");
    expect(periods()).toHaveLength(4);
    expect(foot()).toBe("Depois disso, você está no 5º período.");
    expect(document.activeElement).toBe(button("Adicionar matéria ao 4º período"));

    click("Adicionar matéria ao 4º período");
    const dialog = within(screen.getByRole("dialog", { name: /^Adicionar matéria/ }));
    const search = (value: string) => fireEvent.change(dialog.getByRole("searchbox"), { target: { value } });
    expect(document.activeElement).toBe(dialog.getByRole("searchbox"));
    search(past[0]![0]!);
    expect(dialog.getByText("O que você buscou já está em um dos períodos.")).toBeTruthy();
    search("DCC206");
    fireEvent.click(dialog.getByRole("button", { name: /DCC206/ }));
    expect(dialog.getByRole("status").textContent).toBe(`${nameOf("DCC206")} entrou no 4º período.`);
    expect(document.activeElement).toBe(dialog.getByRole("searchbox"));
    fireEvent.click(dialog.getByRole("button", { name: "Fechar" }));

    click("Confirmar");
    expect(saved()).toEqual(startPlan(catalog, BCC, [...past, ["DCC206"]]));
  });

  test("can end with no past period at all", () => {
    render(<App />);
    review();
    for (let left = 3; left > 0; left--) click("Tirar o 1º período");
    expect(periods()).toHaveLength(0);
    expect(document.activeElement).toBe(button("Adicionar período cursado"));
    expect(foot()).toBe("Depois disso, você está no 1º período.");
    click("Confirmar");
    expect(title()).toBe("Meu plano");
    expect(saved()).toEqual(startPlan(catalog, BCC, []));
  });

  test("changes the curriculum there, at once while nothing was edited", () => {
    render(<App />);
    review();
    choose("Currículo", "2019");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(/currículo 2019/)).toBeTruthy();
    const { pathways } = catalog.courses.find(({ id }) => id === "bcc")!.versions.find(({ id }) => id === "2019")!;
    const setup = { ...BCC, version: "2019", pathway: pathways[0]!.id };
    click("Cursei assim");
    expect(saved()).toEqual(startPlan(catalog, setup, regularPast(catalog, setup)));
  });

  test("asks before the change when something was edited", () => {
    render(<App />);
    review();
    click("Tirar o 3º período");
    choose("Currículo", "2019");
    expect(screen.getByRole("dialog", { name: "Refazer os períodos?" })).toBeTruthy();
    click("Manter como está");
    expect(select("Currículo").value).toBe("2024");
    expect(periods()).toHaveLength(2);

    choose("Currículo", "2019");
    click("Trocar e refazer");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(select("Currículo").value).toBe("2019");
    expect(periods()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });

  test("warns that the start of the 2026 curriculum is unknown, and saves a plan of it", () => {
    const NEW = /^O currículo 2026 é novo, e não encontrei a partir de quando ele vale\./;
    render(<App />);
    review();
    expect(screen.queryByText(NEW)).toBeNull();
    choose("Currículo", "2026");
    expect(screen.getByText(NEW)).toBeTruthy();
    expect(linesOf(3).map(({ textContent }) => textContent)).toContain("Orientação Profissional e de Carreira");
    click("Cursei assim");
    const setup = { ...BCC, version: "2026" };
    expect(saved()).toEqual(startPlan(catalog, setup, regularPast(catalog, setup)));
  });

  test("the core has only the curriculum to change, and its names are the ones of the core", () => {
    render(<App />);
    click("Computação", "Ainda não sei", "3º", "Continuar");
    expect(screen.getByText(/^Preenchi com a grade do tronco comum de Computação, currículo 2024\./)).toBeTruthy();
    expect(within(fold("Mudar currículo")).getAllByRole("combobox", { hidden: true })).toHaveLength(1);
    choose("Currículo", "2026");
    expect(screen.getByText(/^Preenchi com a grade do tronco comum de Computação, currículo 2026\./)).toBeTruthy();
  });

  // On a phone that empty space hid the first subject.
  test("the foot keeps room for the message only while there is something to undo", () => {
    const css = readFileSync(join(import.meta.dirname, "start.css"), "utf8");
    expect(css).toMatch(/\n\.review-note:has\(button\) \{[^}]*min-height/);
    expect(css).not.toMatch(/\n\.review-note \{[^}]*min-height/);
  });

  test("offers Já tenho um plano salvo: importar CSV on the first question and imports straight to the board", async () => {
    const plan = startPlan(catalog, BCC, regularPast(catalog, BCC));
    const csv = planToCsv(catalog, plan);

    render(<App />);
    const importBtn = screen.getByRole("button", { name: "Já tenho um plano salvo: importar CSV" });
    importBtn.focus();
    fireEvent.click(importBtn);
    const dialog = screen.getByRole("dialog", { name: "Importar CSV" });
    expect(dialog.textContent).toContain("Escolha um arquivo CSV salvo pelo Planejei");

    // Closing returns focus to the button.
    fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(importBtn);

    // Reopening and importing a real CSV takes the user straight to the board.
    fireEvent.click(importBtn);
    const reopened = screen.getByRole("dialog", { name: "Importar CSV" });
    const input = reopened.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [new File([csv], "planejei-bcc.csv", { type: "text/csv" })] } });

    const confirm = await within(reopened).findByRole("button", { name: "Importar plano" });
    fireEvent.click(confirm);
    await screen.findByRole("heading", { level: 1, name: "Meu plano" });
    expect(saved()).toEqual(plan);
  });
});
