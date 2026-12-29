import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { App } from "../App.tsx";
import { profiles } from "../data.ts";
import { AreaPicker } from "./AreaPicker.tsx";

const facade = () => within(screen.getByRole("region", { name: "Matérias do 1º ao 6º semestre" }));
const windowOf = (name: string) => facade().getByRole("button", { name: new RegExp(`${name}$`) });
const area = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const chooseCourse = (id: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Seu curso" }), { target: { value: id } });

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

describe("areas", () => {
  function Picker({ onChange }: { onChange(ids: string[]): void }) {
    const [value, setValue] = useState<string[]>([]);
    const change = (ids: string[]) => {
      setValue(ids);
      onChange(ids);
    };
    return <AreaPicker profiles={profiles} value={value} onChange={change} />;
  }

  test("accepts up to two and turns the others off", () => {
    const onChange = vi.fn();
    render(<Picker onChange={onChange} />);
    expect(screen.getByText("Escolha até duas.")).toBeTruthy();
    fireEvent.click(area("Dados e IA"));
    fireEvent.click(area("Matemática"));
    expect(onChange).toHaveBeenLastCalledWith(["data-ai", "math"]);
    expect(screen.getByText("Você escolheu duas. Para trocar, desmarque uma.")).toBeTruthy();
    expect(screen.getAllByRole<HTMLButtonElement>("button").filter((button) => !button.disabled)).toEqual([
      area("Dados e IA"),
      area("Matemática"),
    ]);

    fireEvent.click(area("Dados e IA"));
    expect(onChange).toHaveBeenLastCalledWith(["math"]);
    expect(area("Dados e IA").disabled).toBe(false);
  });

  test("shows the order that comes from the weights, each area once", () => {
    render(<App />);
    expect(screen.getByText("Marque uma área para ver a ordem das sugestões.")).toBeTruthy();
    const order = () => screen.getAllByRole("definition").map((item) => item.textContent);

    fireEvent.click(area("Hardware e Embarcados"));
    expect(order()).toEqual(["Hardware", "Sistemas e redes, física", "Software"]);
    expect(screen.queryByText(/servem para as duas áreas/)).toBeNull();

    fireEvent.click(area("Sistemas, Redes e Segurança"));
    expect(order()).toEqual(["Sistemas e redes, segurança, hardware", "Física", "Software, teoria"]);
    expect(screen.getByText(/servem para as duas áreas/)).toBeTruthy();
  });
});

test("takes the course and the areas to the plan, and keeps them on the way back", async () => {
  render(<App />);
  chooseCourse("bsi");
  fireEvent.click(area("Dados e IA"));
  fireEvent.click(screen.getByRole("link", { name: "Montar meu plano" }));
  await screen.findByRole("heading", { level: 1, name: "Meu plano" });
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Seu curso" }).value).toBe("bsi");
  expect(area("Dados e IA").getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(screen.getByRole("link", { name: "Planejei, início" }));
  await screen.findByRole("heading", { level: 1, name: "O curso inteiro num só plano." });
  expect(screen.getByRole<HTMLSelectElement>("combobox").value).toBe("bsi");
  expect(area("Dados e IA").getAttribute("aria-pressed")).toBe("true");
});
