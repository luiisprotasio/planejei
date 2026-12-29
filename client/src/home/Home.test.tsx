import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { startPlan } from "../../../shared/plan.ts";
import { App } from "../App.tsx";
import { catalog } from "../data.ts";

const facade = () => within(screen.getByRole("region", { name: /^Matérias do 1º ao \dº semestre$/ }));
const windowOf = (name: string) => facade().getByRole("button", { name: new RegExp(`${name}$`) });
const chooseCourse = (id: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Curso" }), { target: { value: id } });

describe("opening", () => {
  test("starts the text with UFMG", () => {
    render(<App />);
    expect(screen.getByText(/^Veja as matérias do seu curso na UFMG/)).toBeTruthy();
  });

  test("shows one scene of the mascot, in the version of the theme", () => {
    const { container } = render(<App />);
    const scenes = () => [...container.querySelectorAll("main img")].map((img) => img.getAttribute("src"));
    expect(scenes()).toEqual([expect.stringContaining("no-boas-vindas-light")]);
    fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));
    expect(scenes()).toEqual([expect.stringContaining("no-boas-vindas-dark")]);
  });

  test("comes in only when the page opens, not on the way back", async () => {
    render(<App />);
    // The same condition as in styles.css.
    const opens = () => screen.getByRole("heading", { level: 1 }).matches("main:not([data-entering]) .opening-text > *");
    expect(opens()).toBe(true);
    chooseCourse("bsi");
    expect(opens()).toBe(true);

    fireEvent.click(screen.getByRole("link", { name: "Montar meu plano" }));
    await screen.findByRole("heading", { level: 1, name: "Qual é o seu curso?" });
    fireEvent.click(screen.getByRole("link", { name: "Planejei, início" }));
    await screen.findByRole("heading", { level: 1, name: "O curso inteiro num só plano." });
    expect(opens()).toBe(false);
  });
});

describe("facade", () => {
  test("shows what comes before and after the chosen subject, in a live region", () => {
    render(<App />);
    fireEvent.click(windowOf("Estrutura de Dados"));
    expect(windowOf("Estrutura de Dados").getAttribute("aria-pressed")).toBe("true");
    const before = screen.getByText(/^Antes dela:/);
    expect(before.textContent).toContain("Programação e Desenvolvimento de Software II");
    expect(before.textContent).toMatch(/Ela abre caminho para .*Algoritmos I[ ,]/);
    expect(before.closest("[aria-live=polite]")).toBeTruthy();
  });

  test("tells when nothing comes before or after", () => {
    render(<App />);
    fireEvent.click(windowOf("Introdução à Economia"));
    expect(facade().getAllByRole("button", { pressed: true })).toHaveLength(1);
    expect(
      screen.getByText("Não tem pré-requisito. Até o 6º semestre, nenhuma obrigatória depende dela."),
    ).toBeTruthy();
  });

  test("five fast choices end in the last one, with its lines", () => {
    const shown = (container: HTMLElement) => ({
      lines: [...container.querySelectorAll(".facade path")].map((path) => path.getAttribute("d")),
      states: [...container.querySelectorAll(".facade-window")].map((window) => window.getAttribute("data-state")),
      text: container.querySelector(".facade-details")!.textContent,
    });
    const direct = render(<App />);
    fireEvent.click(windowOf("Algoritmos I"));
    const expected = shown(direct.container);
    expect(expected.lines).toHaveLength(2);
    direct.unmount();

    const { container } = render(<App />);
    for (const name of ["Compiladores I", "Introdução à Economia", "Cálculo Diferencial e Integral I", "Estrutura de Dados"]) {
      fireEvent.click(windowOf(name));
    }
    fireEvent.click(windowOf("Algoritmos I"));
    expect(shown(container)).toEqual(expected);
    expect(facade().getAllByRole("button", { pressed: true })).toEqual([windowOf("Algoritmos I")]);
  });

  test("the live region changes once for each choice", async () => {
    const { container } = render(<App />);
    const region = container.querySelector(".facade-details")!;
    const added: number[] = [];
    const observer = new MutationObserver((changes) =>
      added.push(changes.flatMap(({ addedNodes }) => [...addedNodes]).length),
    );
    observer.observe(region, { childList: true, characterData: true, subtree: true });

    for (const name of ["Compiladores I", "Algoritmos I"]) {
      fireEvent.click(windowOf(name));
      await act(async () => {});
    }
    fireEvent.click(windowOf("Algoritmos I"));
    await act(async () => {});
    observer.disconnect();

    expect(added).toEqual([1, 1]);
    expect(container.querySelector(".facade-details")).toBe(region);
    expect(region.getAttribute("aria-atomic")).toBe("true");
    expect(region.querySelectorAll(".facade-chosen")).toHaveLength(1);
  });

  test("the windows come in again only when the course changes", () => {
    const { container } = render(<App />);
    const grid = container.querySelector(".facade-grid")!;
    const first = windowOf("Estrutura de Dados");
    fireEvent.click(windowOf("Algoritmos I"));
    expect(windowOf("Estrutura de Dados")).toBe(first);
    expect(grid.hasAttribute("data-changed")).toBe(false);

    const original = screen.getByRole<HTMLSelectElement>("combobox", { name: "Curso" }).value;
    let previous = first;
    for (const id of ["bec", original]) {
      chooseCourse(id);
      expect(grid.hasAttribute("data-changed")).toBe(true);
      expect(windowOf("Estrutura de Dados")).not.toBe(previous);
      previous = windowOf("Estrutura de Dados");
    }
  });

  test("changes the windows with the course and keeps one chosen", () => {
    render(<App />);
    fireEvent.click(windowOf("Compiladores I"));
    expect(facade().getAllByRole("button")).toHaveLength(27);
    chooseCourse("bec");
    expect(facade().queryByRole("button", { name: /Compiladores I$/ })).toBeNull();
    expect(windowOf("Química Geral E")).toBeTruthy();
    expect(facade().getAllByRole("button", { pressed: true })).toEqual([windowOf("Estrutura de Dados")]);
    expect(screen.getByText(/^Obrigatórias de Engenharia de Computação, currículo 2025/)).toBeTruthy();
  });

  test("Computação shows only the three periods that it has", () => {
    const { container } = render(<App />);
    expect(facade().getAllByRole("group")).toHaveLength(6);
    expect(container.querySelector(".facade-source")!.textContent).toContain("do 1º ao 6º");
    chooseCourse("computacao");
    expect(screen.getByRole("region", { name: "Matérias do 1º ao 3º semestre" })).toBeTruthy();
    expect(facade().getAllByRole("group")).toHaveLength(3);
    expect(facade().getAllByRole("button")).toHaveLength(15);
    expect(screen.getByText(/Até o 3º semestre, nenhuma obrigatória depende dela/)).toBeTruthy();
    expect(container.querySelector(".facade-source")!.textContent).toBe(
      "Obrigatórias de Computação, currículo 2024, Tronco comum. Aqui aparecem os semestres do 1º ao 3º.",
    );
  });

  test("shows the whole window that the keyboard reaches, without an animation", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<App />);
    act(() => windowOf("Algoritmos I").focus());
    expect(scrollIntoView.mock.contexts).toEqual([windowOf("Algoritmos I")]);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "instant", block: "nearest", inline: "nearest" });
  });

  test("does not move a window under the mouse", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<App />);
    const target = windowOf("Algoritmos I");
    // jsdom treats every focus as a keyboard focus.
    vi.spyOn(target, "matches").mockReturnValue(false);
    act(() => target.focus());
    expect(document.activeElement).toBe(target);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  test("groups the windows by semester", () => {
    render(<App />);
    const first = facade().getByRole("group", { name: "1º semestre" });
    expect(within(first).getAllByRole("button")).toHaveLength(5);
  });
});

describe("the way to the plan", () => {
  const main = () => within(screen.getByRole("main"));

  test("is a single button, and the areas are not asked here", () => {
    render(<App />);
    expect(main().getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["Montar meu plano"]);
    expect(screen.queryByRole("heading", { name: /áreas/ })).toBeNull();
  });

  test("opens the plan that already exists, and the facade starts from its course", () => {
    const setup = { course: "bsi", version: "2024", pathway: "01", profiles: [], currentPeriod: 4 };
    localStorage.setItem("planejei.plan", JSON.stringify(startPlan(catalog, setup, [])));
    render(<App />);
    expect(main().getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["Abrir meu plano"]);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Curso" }).value).toBe("bsi");
  });

  test("the course of the facade is only for looking", async () => {
    render(<App />);
    chooseCourse("bsi");
    fireEvent.click(screen.getByRole("link", { name: "Montar meu plano" }));
    await screen.findByRole("heading", { level: 1, name: "Qual é o seu curso?" });
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
    expect(localStorage.getItem("planejei.plan")).toBeNull();
  });
});
